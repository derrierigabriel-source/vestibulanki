// Migração histórica da gamificação, executada no login.
//
// Fluxo (idempotente: pode ser interrompido e reexecutado com segurança):
//   1. state.migrations.days_v1 = 'running' (cria o documento de estado se não existir)
//   2. lê sessões, simulados e dias já existentes (somente leitura dos originais)
//   3. grava `legacy` (valores absolutos) nos dias afetados, em lotes pequenos
//   4. recalcula o streak e marca 'done'; a partir daí a migração nunca mais roda
//      (as regras do Firestore impedem voltar de 'done' para 'running')

import {
  collection, doc, getDoc, getDocs, setDoc, writeBatch, serverTimestamp, Timestamp, increment,
} from 'firebase/firestore'
import { db } from './firebase'
import {
  stateRef, dayRef, userRef, getAllDays, GAMIFICATION_SCHEMA_VERSION,
} from './gamificationService'
import { buildDaysMigrationPlan, DAYS_MIGRATION_KEY } from '../gamification/migration'
import { EMPTY_STREAK } from '../gamification/streak'
import { buildXpMigrationPlan, XP_MIGRATION_KEY, XP_MIGRATION_EVENT_ID } from '../gamification/xpMigration'
import { toDayKey } from '../gamification/time'
import { isPerfectSession, isSimulationAce } from '../gamification/achievements'

// Lotes pequenos: cada escrita de `legacy` faz um get() nas regras,
// e o Firestore limita essas leituras por requisição.
const DAY_BATCH_SIZE = 10

const inflight = new Map()

/** Executa a migração uma única vez por usuário (deduplicada dentro da aba). */
export function migrateIfNeeded(uid) {
  if (!inflight.has(uid)) {
    const run = runMigration(uid).then(async (days) => ({ days, xp: await runXpMigration(uid) })).catch((err) => {
      inflight.delete(uid) // permite nova tentativa no próximo carregamento
      throw err
    })
    inflight.set(uid, run)
  }
  return inflight.get(uid)
}

async function runMigration(uid) {
  const snap = await getDoc(stateRef(uid))
  const current = snap.exists() ? snap.data() : null
  const status = current?.migrations?.[DAYS_MIGRATION_KEY]

  if (status === 'done') return { status: 'already-done' }

  if (status !== 'running') {
    await setDoc(
      stateRef(uid),
      {
        schemaVersion: GAMIFICATION_SCHEMA_VERSION,
        ...(current?.streak ? {} : { streak: { ...EMPTY_STREAK } }),
        migrations: { [DAYS_MIGRATION_KEY]: 'running' },
        ...(current ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )
  }

  const [sessionsSnap, simulationsSnap, existingDays] = await Promise.all([
    getDocs(collection(db, 'users', uid, 'sessions')),
    getDocs(collection(db, 'users', uid, 'simulations')),
    getAllDays(uid),
  ])

  const plan = buildDaysMigrationPlan({
    sessions: sessionsSnap.docs.map((d) => d.data()),
    simulations: simulationsSnap.docs.map((d) => d.data()),
    existingDays,
  })

  for (let i = 0; i < plan.dayWrites.length; i += DAY_BATCH_SIZE) {
    const batch = writeBatch(db)
    for (const { dayKey, legacy, goal, goalMet } of plan.dayWrites.slice(i, i + DAY_BATCH_SIZE)) {
      batch.set(dayRef(uid, dayKey), { legacy, goal, goalMet, updatedAt: serverTimestamp() }, { merge: true })
    }
    await batch.commit()
  }

  const final = writeBatch(db)
  final.set(
    stateRef(uid),
    {
      schemaVersion: GAMIFICATION_SCHEMA_VERSION,
      streak: plan.streak,
      migrations: { [DAYS_MIGRATION_KEY]: 'done' },
      migratedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  )
  final.set(
    userRef(uid),
    {
      streak: plan.streak.current,
      ...(plan.lastStudyAt ? { lastStudyDate: Timestamp.fromDate(plan.lastStudyAt) } : {}),
    },
    { merge: true },
  )
  await final.commit()

  return { status: 'migrated', days: plan.dayWrites.length, items: plan.legacyItems }
}

// ─── Migração v2: XP retroativo ───────────────────────────────────────────────
// Concede, num único evento com ID fixo (migration_xp_v2), o XP das atividades
// anteriores à Fase 2, com os mesmos critérios do XP ao vivo. O evento só pode
// ser criado uma vez e é gravado no mesmo batch que marca xp_v2 = 'done'.
async function runXpMigration(uid) {
  const snap = await getDoc(stateRef(uid))
  const state = snap.exists() ? snap.data() : null
  if (state?.migrations?.[XP_MIGRATION_KEY] === 'done') return { status: 'already-done' }

  const [sessionsSnap, simulationsSnap, days] = await Promise.all([
    getDocs(collection(db, 'users', uid, 'sessions')),
    getDocs(collection(db, 'users', uid, 'simulations')),
    getAllDays(uid),
  ])

  const plan = buildXpMigrationPlan({
    sessions: sessionsSnap.docs.map((d) => d.data()),
    simulations: simulationsSnap.docs.map((d) => d.data()),
    days,
  })

  const batch = writeBatch(db)
  const stateUpdate = {
    schemaVersion: GAMIFICATION_SCHEMA_VERSION,
    migrations: { [XP_MIGRATION_KEY]: 'done' },
    updatedAt: serverTimestamp(),
  }
  if (plan.total > 0) {
    batch.set(doc(db, 'users', uid, 'xpEvents', XP_MIGRATION_EVENT_ID), {
      type: 'migration',
      amount: plan.total,
      dayKey: toDayKey(),
      sourceId: 'migration',
      breakdown: plan.breakdown,
      createdAt: serverTimestamp(),
    })
    stateUpdate.xp = increment(plan.total)
    stateUpdate.lastEvents = [XP_MIGRATION_EVENT_ID]
  }
  batch.set(stateRef(uid), stateUpdate, { merge: true })
  await batch.commit()

  return { status: 'migrated', xp: plan.total, breakdown: plan.breakdown }
}

// ─── Varredura v3: conquistas especiais retroativas ───────────────────────────
// Verifica no histórico se o aluno já cumpriu as condições das conquistas
// especiais (que são avaliadas no momento da atividade). Só lê os originais.
export const ACHIEVEMENTS_SCAN_KEY = 'ach_v3'

export async function scanSpecialAchievements(uid) {
  const [sessionsSnap, simulationsSnap] = await Promise.all([
    getDocs(collection(db, 'users', uid, 'sessions')),
    getDocs(collection(db, 'users', uid, 'simulations')),
  ])
  const ids = []
  if (sessionsSnap.docs.some((d) => isPerfectSession(d.data()))) ids.push('perfect_session')
  if (simulationsSnap.docs.some((d) => isSimulationAce(d.data().answers))) ids.push('sim_ace')
  return ids
}
