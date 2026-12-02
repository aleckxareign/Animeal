/**
 * test-care-network.ts
 * ─────────────────────────────────────────────────────────────────
 * End-to-end verification suite for Animeal's Care Network system:
 *   1. Code formatting, normalization, validation & role/member-type metadata
 *   2. Unauthenticated access rejection (401)
 *   3. Flow A: Create Care Network & cryptographic ANM-XXXX-XXXX code generation
 *   4. Flow B: Join Care Network by code & duplicate membership prevention (409)
 *   5. Invalid invitation code rejection (404)
 *   6. Unauthorized regeneration/revocation rejection for non-admin members (403)
 *   7. Flow E: Code regeneration (invalidating previous code) & code revocation
 *   8. Flow D: Email member invitation (6 member types + 4 roles), duplicate guard & acceptance
 *   9. Flow C: Multi-network switching & strict per-network pet/activity isolation
 *
 * Safely backs up and restores server/data/db.json in a finally block.
 */

import * as assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CARE_MEMBER_TYPES,
  MEMBER_TYPE_META,
  ROLE_META,
  getAssignableNetworkMembers,
  normalizeInvitationCode,
  scopeDataToNetwork,
  validateInvitationCode,
} from '../src/utils/care-network.ts'
import { formatDate, formatTime } from '../src/utils/formatters.ts'
import type { ActivityTickerItem, CareNetwork, Pet } from '../src/types/index.ts'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const DB_PATH = path.join(ROOT_DIR, 'server', 'data', 'db.json')
const TEST_PORT = 54921
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`

interface TestUser {
  id: string
  email: string
  name: string
}

const USER_A: TestUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'jon@animeal.test',
  name: 'Jon Paul Berana',
}

const USER_B: TestUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'maria@animeal.test',
  name: 'Maria Santos',
}

const USER_C: TestUser = {
  id: '33333333-3333-4333-8333-333333333333',
  email: 'carlos@animeal.test',
  name: 'Carlos Reyes',
}

const USER_VET: TestUser = {
  id: '44444444-4444-4444-8444-444444444444',
  email: 'dr.santos@vetclinic.ph',
  name: 'Dr. Elena Santos',
}

async function apiRequest<T = Record<string, unknown>>(
  endpoint: string,
  options: {
    method?: string
    user?: TestUser
    body?: Record<string, unknown>
  } = {},
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (options.user) {
    headers['x-dev-user-id'] = options.user.id
    headers['x-dev-user-email'] = options.user.email
    headers['x-dev-user-name'] = options.user.name
  }

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  const data = (await res.json()) as T
  return { status: res.status, data }
}

async function waitForServerReady(maxWaitMs = 8000): Promise<void> {
  const deadline = Date.now() + maxWaitMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/api/household`)
      if (res.ok) return
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 150))
  }
  throw new Error(`Backend server did not start on port ${TEST_PORT} within ${maxWaitMs}ms`)
}

async function runSuite(): Promise<void> {
  const dbExisted = fs.existsSync(DB_PATH)
  const dbBackup = dbExisted ? fs.readFileSync(DB_PATH, 'utf-8') : null
  let serverProc: ChildProcess | null = null

  let passed = 0
  const pass = (label: string) => {
    passed += 1
    console.log(`  ✓ [${passed}] ${label}`)
  }

  try {
    console.log('\n🐾 Animeal Care Network End-to-End Verification Suite\n')

    // ── 1. Unit Tests: Utilities, Metadata & Permissions ──
    assert.equal(normalizeInvitationCode('  anm-7k92-pqx4  '), 'ANM-7K92-PQX4')
    assert.equal(normalizeInvitationCode('anm7k92pqx4'), 'ANM-7K92-PQX4')
    assert.equal(normalizeInvitationCode('7k92pqx4'), 'ANM-7K92-PQX4')
    assert.equal(validateInvitationCode('').valid, false)
    assert.equal(validateInvitationCode('BAD-CODE').valid, false)
    assert.equal(validateInvitationCode('anm-abcd-2345').valid, true)
    assert.equal(CARE_MEMBER_TYPES.length, 6)
    for (const mt of CARE_MEMBER_TYPES) {
      assert.ok(MEMBER_TYPE_META[mt].label.length > 0)
    }
    assert.equal(ROLE_META.owner.canManageNetwork, true)
    assert.equal(ROLE_META.owner.canDeletePets, true)
    assert.equal(ROLE_META.admin.canManageNetwork, true)
    assert.equal(ROLE_META.admin.canDeletePets, false)
    assert.equal(ROLE_META.member.canLogCare, true)
    assert.equal(ROLE_META.member.canEditPets, false)
    assert.equal(ROLE_META.viewer.canLogCare, false)
    assert.equal(ROLE_META.viewer.canEditPets, false)
    assert.equal(formatTime('08:00'), '8:00 AM')
    assert.equal(formatTime('19:30'), '7:30 PM')
    assert.equal(formatTime('00:05'), '12:05 AM')
    assert.ok(!formatDate('2026-12-02').includes('Invalid'))
    pass('Code normalization, time/date formatters, 6 member types, and 4 role permission matrices verified')

    // Start isolated Express server
    serverProc = spawn(process.execPath, ['server/index.js'], {
      cwd: ROOT_DIR,
      env: {
        ...process.env,
        PORT: String(TEST_PORT),
        NODE_ENV: 'development',
      },
      stdio: 'pipe',
    })
    await waitForServerReady()
    pass(`Spawned isolated Express backend on port ${TEST_PORT}`)

    // ── 2. Unauthenticated Access Blocked ──
    const unauthGet = await apiRequest('/api/care-networks')
    assert.equal(unauthGet.status, 401)
    const unauthPost = await apiRequest('/api/care-networks', {
      method: 'POST',
      body: { name: 'Unauthorized Net' },
    })
    assert.equal(unauthPost.status, 401)
    pass('Unauthenticated Care Network requests rejected with HTTP 401')

    // ── 3. Flow A: Create Care Network (User A) ──
    const createRes1 = await apiRequest<{
      ok: boolean
      networkId: string
      name: string
      inviteCode: string
    }>('/api/care-networks', {
      method: 'POST',
      user: USER_A,
      body: {
        name: 'Berana Family Care',
        description: 'Primary home care network for Dogu',
        petIds: ['pet-dogu-1'],
      },
    })
    assert.equal(createRes1.status, 201)
    assert.equal(createRes1.data.ok, true)
    assert.match(createRes1.data.inviteCode, /^ANM-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
    assert.notEqual(createRes1.data.inviteCode, 'ANM-7K92-PQX4')
    const net1Id = createRes1.data.networkId
    const initialCode1 = createRes1.data.inviteCode
    pass(`Flow A: User A created "Berana Family Care" with unique backend code ${initialCode1}`)

    // ── 4. Flow B: Join Care Network by Code & Duplicate Prevention (User B) ──
    const spacedLowerCode = `  ${initialCode1.toLowerCase()}  `
    const joinResB = await apiRequest<{
      ok: boolean
      networkId: string
      networkName: string
    }>('/api/care-networks/join', {
      method: 'POST',
      user: USER_B,
      body: { code: spacedLowerCode },
    })
    assert.equal(joinResB.status, 200)
    assert.equal(joinResB.data.ok, true)
    assert.equal(joinResB.data.networkId, net1Id)

    const dupJoinResB = await apiRequest<{
      ok: boolean
      reason: string
    }>('/api/care-networks/join', {
      method: 'POST',
      user: USER_B,
      body: { code: initialCode1 },
    })
    assert.equal(dupJoinResB.status, 409)
    assert.equal(dupJoinResB.data.reason, 'already_member')
    pass('Flow B: User B joined with trimmed/lowercased code & duplicate join rejected with 409 already_member')

    // ── 5. Invalid Code Scenario ──
    const invalidJoin = await apiRequest<{
      ok: boolean
      reason: string
    }>('/api/care-networks/join', {
      method: 'POST',
      user: USER_C,
      body: { code: 'ANM-9999-ZZZZ' },
    })
    assert.equal(invalidJoin.status, 404)
    assert.equal(invalidJoin.data.reason, 'invalid_code')
    pass('Invalid invitation code rejected with 404 invalid_code')

    // ── 6. Unauthorized Regeneration & Revocation Blocked ──
    const unauthRegen = await apiRequest<{ ok: boolean; reason: string }>(
      `/api/care-networks/${net1Id}/regenerate-code`,
      { method: 'POST', user: USER_B },
    )
    assert.equal(unauthRegen.status, 403)
    assert.equal(unauthRegen.data.reason, 'unauthorized')

    const unauthRevoke = await apiRequest<{ ok: boolean; reason: string }>(
      `/api/care-networks/${net1Id}/revoke-code`,
      { method: 'POST', user: USER_B },
    )
    assert.equal(unauthRevoke.status, 403)
    assert.equal(unauthRevoke.data.reason, 'unauthorized')
    pass('Non-admin member blocked from regenerating or revoking invitation codes (403 unauthorized)')

    // ── 7. Flow E: Regenerate Code (Invalidates Old Code) & Revoke Code ──
    const regenRes = await apiRequest<{
      ok: boolean
      inviteCode: string
      inviteCodeStatus: string
    }>(`/api/care-networks/${net1Id}/regenerate-code`, {
      method: 'POST',
      user: USER_A,
    })
    assert.equal(regenRes.status, 200)
    const regeneratedCode1 = regenRes.data.inviteCode
    assert.notEqual(regeneratedCode1, initialCode1)
    assert.match(regeneratedCode1, /^ANM-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)

    // Old code must fail now
    const joinOldCode = await apiRequest<{ ok: boolean; reason: string }>(
      '/api/care-networks/join',
      {
        method: 'POST',
        user: USER_C,
        body: { code: initialCode1 },
      },
    )
    assert.equal(joinOldCode.status, 404)

    // New regenerated code must succeed
    const joinNewCode = await apiRequest<{ ok: boolean; networkId: string }>(
      '/api/care-networks/join',
      {
        method: 'POST',
        user: USER_C,
        body: { code: regeneratedCode1 },
      },
    )
    assert.equal(joinNewCode.status, 200)
    assert.equal(joinNewCode.data.networkId, net1Id)

    // Revoke code and verify further joins fail
    const revokeRes = await apiRequest<{
      ok: boolean
      inviteCode: string | null
      inviteCodeStatus: string
    }>(`/api/care-networks/${net1Id}/revoke-code`, {
      method: 'POST',
      user: USER_A,
    })
    assert.equal(revokeRes.status, 200)
    assert.equal(revokeRes.data.inviteCode, null)
    assert.equal(revokeRes.data.inviteCodeStatus, 'revoked')

    const joinAfterRevoke = await apiRequest<{ ok: boolean }>(
      '/api/care-networks/join',
      {
        method: 'POST',
        user: USER_VET,
        body: { code: regeneratedCode1 },
      },
    )
    assert.notEqual(joinAfterRevoke.status, 200)
    pass(`Flow E: Regenerated code (${regeneratedCode1}) invalidated previous code, and revocation blocked new code joins`)

    // ── 8. Flow D: Invite Member by Email (Veterinarian + Viewer), Duplicate Check & Accept ──
    const inviteVetRes = await apiRequest<{
      ok: boolean
      member: { id: string; role: string; memberType: string; status: string }
    }>(`/api/care-networks/${net1Id}/members`, {
      method: 'POST',
      user: USER_A,
      body: {
        email: USER_VET.email,
        name: USER_VET.name,
        memberType: 'veterinarian',
        role: 'viewer',
      },
    })
    assert.equal(inviteVetRes.status, 201)
    assert.equal(inviteVetRes.data.member.memberType, 'veterinarian')
    assert.equal(inviteVetRes.data.member.role, 'viewer')
    assert.equal(inviteVetRes.data.member.status, 'invited')

    const dupInviteVet = await apiRequest<{ ok: boolean }>(
      `/api/care-networks/${net1Id}/members`,
      {
        method: 'POST',
        user: USER_A,
        body: {
          email: USER_VET.email,
          memberType: 'veterinarian',
          role: 'viewer',
        },
      },
    )
    assert.equal(dupInviteVet.status, 409)

    // Vet fetches incoming invitations
    const vetBundleBefore = await apiRequest<{
      networks: CareNetwork[]
      incomingInvites: Array<{ id: string; networkId: string; role: string; memberType: string }>
    }>('/api/care-networks', { user: USER_VET })
    assert.equal(vetBundleBefore.data.networks.length, 0)
    assert.equal(vetBundleBefore.data.incomingInvites.length, 1)
    const pendingInviteId = vetBundleBefore.data.incomingInvites[0].id

    // Vet accepts invitation
    const acceptVet = await apiRequest<{ ok: boolean; networkId: string }>(
      `/api/care-networks/invites/${pendingInviteId}/accept`,
      { method: 'POST', user: USER_VET },
    )
    assert.equal(acceptVet.status, 200)
    assert.equal(acceptVet.data.networkId, net1Id)

    const vetBundleAfter = await apiRequest<{
      networks: CareNetwork[]
      incomingInvites: Array<{ id: string }>
    }>('/api/care-networks', { user: USER_VET })
    assert.equal(vetBundleAfter.data.networks.length, 1)
    assert.equal(vetBundleAfter.data.networks[0].myRole, 'viewer')
    assert.equal(vetBundleAfter.data.incomingInvites.length, 0)
    pass('Flow D: Veterinarian invited as read-only viewer, duplicate invite blocked (409), and invite acceptance verified')

    // ── 9. Flow C: Multi-Network Creation, Switching & Data Isolation ──
    const createRes2 = await apiRequest<{
      ok: boolean
      networkId: string
      inviteCode: string
    }>('/api/care-networks', {
      method: 'POST',
      user: USER_A,
      body: {
        name: 'Weekend Pet Sitter Group',
        description: 'Dedicated cat sitter coordination for Milo',
        petIds: ['pet-milo-2'],
      },
    })
    assert.equal(createRes2.status, 201)
    assert.notEqual(createRes2.data.inviteCode, regeneratedCode1)

    const ownerBundle = await apiRequest<{ networks: CareNetwork[] }>(
      '/api/care-networks',
      { user: USER_A },
    )
    assert.equal(ownerBundle.data.networks.length, 2)
    const network1 = ownerBundle.data.networks.find((n) => n.id === net1Id) ?? null
    const network2 =
      ownerBundle.data.networks.find((n) => n.id === createRes2.data.networkId) ?? null
    assert.ok(network1)
    assert.ok(network2)
    assert.equal(network1.memberCount, 4) // Owner + User B + User C + Vet
    assert.equal(network2.memberCount, 1) // Owner only

    // Verify zero cross-network pet or activity leakage when switching networks
    const samplePets: Pet[] = [
      {
        id: 'pet-dogu-1',
        name: 'Dogu',
        species: 'dog',
        breed: 'Aspin',
        weight: 12,
        age: 3,
        neutered: true,
        lifeStage: 'adult',
        dailyCalorieTarget: 520,
        waterGoal: 600,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'pet-milo-2',
        name: 'Milo',
        species: 'cat',
        breed: 'Puspin',
        weight: 4.2,
        age: 2,
        neutered: true,
        lifeStage: 'adult',
        dailyCalorieTarget: 240,
        waterGoal: 210,
        createdAt: new Date().toISOString(),
      },
    ]

    const sampleActivities: ActivityTickerItem[] = [
      {
        id: 'act-1',
        type: 'meal',
        actorName: 'Maria Santos',
        actorColor: '#44632f',
        petId: 'pet-dogu-1',
        petName: 'Dogu',
        summary: 'Fed Dogu 150g Chicken & Brown Rice',
        detail: '+260 kcal',
        timestamp: new Date().toISOString(),
      },
      {
        id: 'act-2',
        type: 'water',
        actorName: 'Jon Paul Berana',
        actorColor: '#164040',
        petId: 'pet-milo-2',
        petName: 'Milo',
        summary: 'Logged +80ml water for Milo',
        timestamp: new Date().toISOString(),
      },
    ]

    const scopedNet1 = scopeDataToNetwork(network1, samplePets, sampleActivities)
    assert.deepEqual(
      scopedNet1.networkPets.map((p) => p.id),
      ['pet-dogu-1'],
    )
    assert.deepEqual(
      scopedNet1.networkActivities.map((a) => a.id),
      ['act-1'],
    )

    const scopedNet2 = scopeDataToNetwork(network2, samplePets, sampleActivities)
    assert.deepEqual(
      scopedNet2.networkPets.map((p) => p.id),
      ['pet-milo-2'],
    )
    assert.deepEqual(
      scopedNet2.networkActivities.map((a) => a.id),
      ['act-2'],
    )
    pass('Flow C: Multi-network switching strictly isolates members, connected pets, and activity feed with zero leakage')

    const assignableNet1 = getAssignableNetworkMembers({
      petId: 'pet-dogu-1',
      careNetworks: ownerBundle.data.networks,
      activeNetwork: network1,
      currentUser: { id: USER_A.id, fullName: USER_A.name, email: USER_A.email },
    })
    assert.equal(assignableNet1.length, 3) // Owner + User B + User C (excludes read-only viewer Vet)
    assert.equal(assignableNet1[0].isCurrentUser, true)
    assert.ok(!assignableNet1.some((m) => m.name === USER_VET.name))
    pass('Care Schedule assignable members include active care members and exclude read-only viewers')

    console.log(`\n🎉 All ${passed} Care Network verification checks passed!\n`)
  } finally {
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM')
    }
    if (dbExisted && dbBackup !== null) {
      fs.writeFileSync(DB_PATH, dbBackup, 'utf-8')
    } else if (!dbExisted && fs.existsSync(DB_PATH)) {
      fs.unlinkSync(DB_PATH)
    }
  }
}

runSuite().catch((err) => {
  console.error('\n✗ Care Network verification failed:', err)
  process.exit(1)
})
