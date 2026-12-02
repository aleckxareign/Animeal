import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import { createClient } from '@supabase/supabase-js'
import { handleAiChat, handleAiScan, handleAiAnalyzeText, handleAiTranscribe } from './gemini-proxy.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const PORT = process.env.PORT || 3001

// ── 1. SECURITY HEADERS (Helmet) ──
const isProduction = process.env.NODE_ENV === 'production'

app.use(
  helmet({
    // Enable CSP only in production (Vite HMR needs loosened rules in dev)
    contentSecurityPolicy: isProduction
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", 'data:', 'https:'],
            connectSrc: ["'self'", 'https://*.supabase.co', 'https://generativelanguage.googleapis.com'],
            fontSrc: ["'self'", 'https:', 'data:'],
            objectSrc: ["'none'"],
            upgradeInsecureRequests: [],
          },
        }
      : false,
    crossOriginEmbedderPolicy: false,
    // Enforce HSTS in production
    strictTransportSecurity: isProduction
      ? { maxAge: 31536000, includeSubDomains: true }
      : false,
  })
)

// ── Disable X-Powered-By to avoid fingerprinting ──
app.disable('x-powered-by')

// ── 2. CORS STRICT ORIGIN RESTRICTION ──
const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  process.env.FRONTEND_URL,
].filter(Boolean)

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile curl, internal health checks)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true)
      }
      return callback(new Error('CORS policy: Access blocked from unauthorized origin.'))
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
)

// ── 3. RATE LIMITING ──
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // 200 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again in 15 minutes.' },
})

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // 30 AI requests per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Masyadong mabilis ang AI requests! Paki-subukan ulit makalipas ang ilang minuto.',
    fallback: true,
  },
})

app.use('/api', generalLimiter)
app.use('/api/ai', aiLimiter)

app.use(express.json({ limit: '15mb' }))

// ── 4. Secure Cookies helper (used if session cookies ever needed) ──
// Sessions are JWT-based via Supabase; cookies are set by Supabase client-side.
// If you ever set server-side cookies, always use:
// res.cookie('name', value, { httpOnly: true, secure: isProduction, sameSite: 'strict' })

// ── 5. Disable debug-mode info leakage ──
if (!isProduction) {
  console.info('⚠️  Running in DEVELOPMENT mode. Set NODE_ENV=production before deploying.')
}

// Database file path
const DATA_DIR = path.join(__dirname, 'data')
const DB_FILE = path.join(DATA_DIR, 'db.json')

// ── 6. INPUT SANITIZATION HELPERS ──
/**
 * Strip HTML tags and control characters from a string to prevent XSS/injection.
 * Since Express JSON bodies go into a JSON file (not SQL), the main risk is stored XSS
 * if any value is later rendered via innerHTML. Strip tags as a defence-in-depth measure.
 */
function sanitizeString(value, maxLen = 500) {
  if (typeof value !== 'string') return value
  return value
    .replace(/<[^>]*>/g, '')          // strip HTML tags
    .replace(/[^\x09\x0A\x0D\x20-\uFFFF]/g, '') // strip control chars
    .trim()
    .slice(0, maxLen)
}

function sanitizePet(pet) {
  if (!pet || typeof pet !== 'object') return pet
  return {
    ...pet,
    name: sanitizeString(pet.name, 100),
    breed: sanitizeString(pet.breed, 100),
    notes: sanitizeString(pet.notes, 1000),
  }
}

function sanitizeFeeding(feeding) {
  if (!feeding || typeof feeding !== 'object') return feeding
  return {
    ...feeding,
    foodName: sanitizeString(feeding.foodName, 200),
    fedBy: sanitizeString(feeding.fedBy, 100),
    notes: sanitizeString(feeding.notes, 500),
  }
}

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true })
}

// Initial default database structure
const defaultDb = {
  pets: [
    {
      id: 'sample-bruno',
      name: 'Bruno',
      species: 'dog',
      breed: 'Golden Retriever',
      weight: 12,
      age: 24,
      neutered: true,
      lifeStage: 'adult',
      avatarEmoji: '🐕',
      dailyCalorieTarget: 720,
      waterGoal: 600,
      createdAt: new Date().toISOString(),
    },
  ],
  feedings: [
    {
      id: 'feed-1',
      petId: 'sample-bruno',
      foodId: 'dog-ped-adult',
      foodName: 'Pedigree Adult Chicken & Vegetables',
      portion: 180,
      unit: 'g',
      calories: 621,
      protein: 38,
      fat: 18,
      fiber: 9,
      fedBy: 'Maria',
      timestamp: new Date().toISOString(),
    },
  ],
  waterLogs: [
    {
      id: 'water-1',
      petId: 'sample-bruno',
      amount: 450,
      timestamp: new Date().toISOString(),
    },
  ],
  weightLogs: [
    {
      id: 'weight-1',
      petId: 'sample-bruno',
      weight: 12.4,
      date: new Date().toISOString(),
      notes: 'Healthy active weight',
    },
  ],
  tasks: [
    {
      id: 'task-1',
      petId: 'sample-bruno',
      type: 'deworming',
      title: 'Deworming Booster',
      notes: 'Quarterly veterinary scheduled dose',
      frequency: 'monthly',
      time: '09:00',
      dueDate: new Date(Date.now() + 3 * 86400000).toISOString(),
      completed: false,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'task-2',
      petId: 'sample-bruno',
      type: 'feeding',
      title: 'Dinner Time (180g)',
      frequency: 'daily',
      time: '18:00',
      dueDate: new Date().toISOString(),
      completed: false,
      createdAt: new Date().toISOString(),
    },
  ],
  household: [
    { id: 'owner', name: 'Me', color: '#44632f', isOwner: true },
    { id: 'member-1', name: 'Maria', color: '#164040', isOwner: false },
    { id: 'member-2', name: 'Kuya Jun', color: '#b5432f', isOwner: false },
  ],
  customFoods: [],
}

// In-memory DB cache for ultra-fast, zero-overhead reads
let inMemoryDb = null

// Load DB with atomic fallback
function readDb() {
  if (inMemoryDb) return inMemoryDb
  try {
    if (!fs.existsSync(DB_FILE)) {
      writeDb(defaultDb)
      inMemoryDb = JSON.parse(JSON.stringify(defaultDb))
      return inMemoryDb
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8')
    inMemoryDb = JSON.parse(raw)
    return inMemoryDb
  } catch (err) {
    console.error('Error reading db, using defaults:', err)
    inMemoryDb = JSON.parse(JSON.stringify(defaultDb))
    return inMemoryDb
  }
}

// Atomic & Safe DB Writer: writes to unique .tmp file first, then atomically renames
function writeDb(data) {
  inMemoryDb = data
  try {
    const tmpFile = `${DB_FILE}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8')
    fs.renameSync(tmpFile, DB_FILE)
  } catch (err) {
    console.error('Error atomic writing db:', err)
  }
}

// ID Generator
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9)
}

// Scientific RER Calorie Formula
function calculateDailyCalories(weightKg, species, lifeStage, neutered) {
  if (weightKg <= 0) return 0
  const rer = 70 * Math.pow(weightKg, 0.75)
  let multiplier = 1.6
  if (species === 'dog') {
    if (lifeStage === 'puppy') multiplier = 2.0
    else if (lifeStage === 'senior') multiplier = 1.4
    else multiplier = neutered ? 1.6 : 1.8
  } else {
    if (lifeStage === 'kitten') multiplier = 2.5
    else if (lifeStage === 'senior') multiplier = 1.1
    else multiplier = neutered ? 1.2 : 1.4
  }
  return Math.round(rer * multiplier)
}

// ─────────────────────────────────────────────────────────
// API ROUTES
// ─────────────────────────────────────────────────────────

// Root info route
app.get('/', (req, res) => {
  res.send(`
    <html>
      <body style="font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 90vh; background: #f6f3ec; color: #164040;">
        <h1>🐾 Animeal Backend API is Running</h1>
        <p>This is the backend server (port 3001). To view the actual website, open:</p>
        <p><a href="http://localhost:5173" style="font-size: 1.25rem; font-weight: bold; color: #44632f;">👉 http://localhost:5173</a></p>
      </body>
    </html>
  `)
})

// Health Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Animeal Backend API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  })
})

// ── 1. PETS ──
app.get('/api/pets', (req, res) => {
  const db = readDb()
  res.json(db.pets || [])
})

app.post('/api/pets', (req, res) => {
  const db = readDb()
  const {
    name,
    species,
    breed,
    weight,
    age,
    neutered,
    lifeStage,
    avatarEmoji,
    dietaryPreference,
    preferredFoods,
    avoidedFoods,
  } = req.body

  const weightNum = Number(weight) || 5
  const dailyCalorieTarget = calculateDailyCalories(weightNum, species, lifeStage, neutered)
  const waterGoal = Math.round(weightNum * 50)

  const newPet = {
    id: generateId(),
    name: name || 'Furry Friend',
    species: species || 'dog',
    breed: breed || 'Mixed Breed',
    weight: weightNum,
    age: Number(age) || 12,
    neutered: Boolean(neutered),
    sex: ['male', 'female'].includes(req.body.sex) ? req.body.sex : 'unknown',
    lifeStage: lifeStage || 'adult',
    avatarEmoji: avatarEmoji || (species === 'cat' ? '🐱' : '🐕'),
    dailyCalorieTarget,
    waterGoal,
    dietaryPreference: dietaryPreference || 'any',
    preferredFoods: Array.isArray(preferredFoods) ? preferredFoods : [],
    avoidedFoods: Array.isArray(avoidedFoods) ? avoidedFoods : [],
    createdAt: new Date().toISOString(),
  }

  db.pets.push(newPet)
  writeDb(db)
  res.status(201).json(newPet)
})

app.put('/api/pets/:id', (req, res) => {
  const db = readDb()
  const idx = db.pets.findIndex((p) => p.id === req.params.id)
  if (idx === -1) return res.status(404).json({ error: 'Pet not found' })

  const current = db.pets[idx]
  const updated = { ...current, ...req.body }

  if (req.body.weight || req.body.species || req.body.lifeStage || req.body.neutered !== undefined) {
    updated.dailyCalorieTarget = calculateDailyCalories(
      updated.weight,
      updated.species,
      updated.lifeStage,
      updated.neutered
    )
    updated.waterGoal = Math.round(updated.weight * 50)
  }

  db.pets[idx] = updated
  writeDb(db)
  res.json(updated)
})

app.delete('/api/pets/:id', (req, res) => {
  const db = readDb()
  db.pets = db.pets.filter((p) => p.id !== req.params.id)
  db.feedings = db.feedings.filter((f) => f.petId !== req.params.id)
  db.waterLogs = db.waterLogs.filter((w) => w.petId !== req.params.id)
  db.weightLogs = db.weightLogs.filter((w) => w.petId !== req.params.id)
  db.tasks = db.tasks.filter((t) => t.petId !== req.params.id)
  writeDb(db)
  res.json({ success: true, message: 'Pet and associated logs removed' })
})

// ── 2. FEEDING & NUTRITION ──
app.get('/api/feedings', (req, res) => {
  const db = readDb()
  const { petId, todayOnly } = req.query
  let list = db.feedings || []
  if (petId) {
    list = list.filter((f) => f.petId === petId)
  }
  if (todayOnly === 'true') {
    const todayStr = new Date().toDateString()
    list = list.filter((f) => new Date(f.timestamp).toDateString() === todayStr && !f.undone)
  }
  res.json(list)
})

app.post('/api/feedings', (req, res) => {
  const db = readDb()
  const entry = {
    ...req.body,
    id: generateId(),
    timestamp: req.body.timestamp || new Date().toISOString(),
  }
  db.feedings.unshift(entry)
  writeDb(db)
  res.status(201).json(entry)
})

app.post('/api/feedings/:id/undo', (req, res) => {
  const db = readDb()
  const item = db.feedings.find((f) => f.id === req.params.id)
  if (!item) return res.status(404).json({ error: 'Feeding entry not found' })
  item.undone = true
  writeDb(db)
  res.json(item)
})

app.put('/api/feedings/:id', (req, res) => {
  const db = readDb()
  const idx = db.feedings.findIndex((f) => f.id === req.params.id)
  if (idx === -1) return res.status(404).json({ error: 'Feeding entry not found' })
  db.feedings[idx] = { ...db.feedings[idx], ...req.body }
  writeDb(db)
  res.json(db.feedings[idx])
})

app.delete('/api/feedings/:id', (req, res) => {
  const db = readDb()
  db.feedings = db.feedings.filter((f) => f.id !== req.params.id)
  writeDb(db)
  res.json({ success: true, message: 'Feeding removed' })
})

// ── 3. WELLNESS (WATER & WEIGHT) ──
app.get('/api/wellness/water/:petId', (req, res) => {
  const db = readDb()
  const list = (db.waterLogs || []).filter((w) => w.petId === req.params.petId)
  const todayStr = new Date().toDateString()
  const todayTotal = list
    .filter((w) => new Date(w.timestamp).toDateString() === todayStr)
    .reduce((sum, w) => sum + w.amount, 0)
  res.json({ logs: list, todayTotal })
})

app.post('/api/wellness/water', (req, res) => {
  const db = readDb()
  const entry = {
    id: generateId(),
    petId: req.body.petId,
    amount: Number(req.body.amount) || 50,
    timestamp: new Date().toISOString(),
  }
  db.waterLogs.unshift(entry)
  writeDb(db)
  res.status(201).json(entry)
})

app.get('/api/wellness/weight/:petId', (req, res) => {
  const db = readDb()
  const list = (db.weightLogs || [])
    .filter((w) => w.petId === req.params.petId)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
  res.json(list)
})

app.post('/api/wellness/weight', (req, res) => {
  const db = readDb()
  const entry = {
    id: generateId(),
    petId: req.body.petId,
    weight: Number(req.body.weight),
    date: req.body.date || new Date().toISOString(),
    notes: req.body.notes || '',
  }
  db.weightLogs.unshift(entry)
  writeDb(db)
  res.status(201).json(entry)
})

// ── 4. CARE SCHEDULE & TASKS ──
app.get('/api/tasks', (req, res) => {
  const db = readDb()
  const { petId } = req.query
  let list = db.tasks || []
  if (petId) {
    list = list.filter((t) => t.petId === petId)
  }
  res.json(list)
})

app.post('/api/tasks', (req, res) => {
  const db = readDb()
  const task = {
    ...req.body,
    id: generateId(),
    completed: false,
    createdAt: new Date().toISOString(),
  }
  db.tasks.unshift(task)
  writeDb(db)
  res.status(201).json(task)
})

app.put('/api/tasks/:id/complete', (req, res) => {
  const db = readDb()
  const task = db.tasks.find((t) => t.id === req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found' })
  task.completed = true
  task.completedBy = req.body.completedBy || 'Me'
  task.completedAt = new Date().toISOString()
  writeDb(db)
  res.json(task)
})

app.delete('/api/tasks/:id', (req, res) => {
  const db = readDb()
  db.tasks = db.tasks.filter((t) => t.id !== req.params.id)
  writeDb(db)
  res.json({ success: true })
})

// ── 5. SHARED HOUSEHOLD ──
app.get('/api/household', (req, res) => {
  const db = readDb()
  res.json(db.household || [])
})

app.post('/api/household', (req, res) => {
  const db = readDb()
  const colors = ['#44632f', '#164040', '#b5432f', '#8b6914', '#6b21a8', '#0e7490']
  const member = {
    id: generateId(),
    name: req.body.name || 'Family Member',
    color: colors[db.household.length % colors.length],
    isOwner: false,
  }
  db.household.push(member)
  writeDb(db)
  res.status(201).json(member)
})

app.put('/api/household/:id', (req, res) => {
  const db = readDb()
  const idx = db.household.findIndex((m) => m.id === req.params.id)
  if (idx === -1) return res.status(404).json({ error: 'Household member not found' })
  db.household[idx] = { ...db.household[idx], ...req.body }
  writeDb(db)
  res.json(db.household[idx])
})

app.delete('/api/household/:id', (req, res) => {
  const db = readDb()
  db.household = db.household.filter((m) => m.id !== req.params.id)
  writeDb(db)
  res.json({ success: true, message: 'Household member removed' })
})

// ── 5.05 CARE NETWORKS BACKEND (JWT-Verified Multi-Network & Invite Code Engine) ──
const supabaseAdminVerify =
  process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY
    ? createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null

function generateSecureInviteCode(existingNetworks = []) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const existingCodes = new Set(
    existingNetworks
      .map((n) => (n.inviteCode ? String(n.inviteCode).toUpperCase() : ''))
      .filter(Boolean),
  )
  while (true) {
    const bytes = crypto.randomBytes(8)
    let code = 'ANM-'
    for (let i = 0; i < 8; i++) {
      if (i === 4) code += '-'
      code += alphabet[bytes[i] % 32]
    }
    if (!existingCodes.has(code)) return code
  }
}

function normalizeInviteCodeServer(raw) {
  const compact = String(raw || '').trim().toUpperCase().replace(/\s+/g, '')
  if (!compact) return ''
  const alnum = compact.replace(/[^A-Z0-9]/g, '')
  if (alnum.length === 11 && alnum.startsWith('ANM')) {
    return `ANM-${alnum.slice(3, 7)}-${alnum.slice(7, 11)}`
  }
  if (alnum.length === 8) {
    return `ANM-${alnum.slice(0, 4)}-${alnum.slice(4, 8)}`
  }
  return compact
}

async function resolveCareNetworkAuth(req) {
  const authHeader = req.headers.authorization || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (token && supabaseAdminVerify) {
    try {
      const { data, error } = await supabaseAdminVerify.auth.getUser(token)
      if (!error && data?.user) {
        const u = data.user
        const email = (u.email || '').toLowerCase()
        const fullName =
          u.user_metadata?.full_name ||
          u.user_metadata?.name ||
          (email ? email.split('@')[0] : 'Member')
        return {
          id: u.id,
          email,
          fullName,
          avatarUrl: u.user_metadata?.avatar_url || u.user_metadata?.picture || undefined,
        }
      }
    } catch {
      // Ignore verification error
    }
  }
  // Local test header fallback only in non-production
  if (!isProduction && req.headers['x-dev-user-id']) {
    return {
      id: String(req.headers['x-dev-user-id']),
      email: String(req.headers['x-dev-user-email'] || '').toLowerCase(),
      fullName: String(req.headers['x-dev-user-name'] || 'Member'),
    }
  }
  return null
}

function getMemberRoleInNetwork(net, userId) {
  if (!net || !userId) return null
  if (net.ownerId === userId) return 'owner'
  const active = (net.members || []).find(
    (m) => m.status === 'active' && m.userId === userId,
  )
  return active ? active.role : null
}

app.get('/api/care-networks', async (req, res) => {
  const user = await resolveCareNetworkAuth(req)
  if (!user) return res.status(401).json({ error: 'Authentication required' })

  const db = readDb()
  db.careNetworks = db.careNetworks || []

  const networks = []
  const incomingInvites = []

  for (const net of db.careNetworks) {
    const role = getMemberRoleInNetwork(net, user.id)
    const activeCount = Math.max(
      1,
      (net.members || []).filter((m) => m.status === 'active').length,
    )
    const petIds = Array.isArray(net.petIds) ? net.petIds : []

    if (role) {
      networks.push({
        ...net,
        inviteCode: net.inviteCodeStatus === 'active' ? net.inviteCode : null,
        myRole: role,
        memberCount: activeCount,
        petCount: petIds.length,
        petIds,
      })
    } else if (user.email) {
      const pending = (net.members || []).find(
        (m) => m.status === 'invited' && (m.email || '').toLowerCase() === user.email,
      )
      if (pending) {
        incomingInvites.push({
          id: pending.id,
          networkId: net.id,
          networkName: net.name,
          ownerId: net.ownerId,
          ownerName: net.ownerName,
          email: pending.email,
          role: pending.role === 'owner' ? 'member' : pending.role,
          memberType: pending.memberType || 'family_member',
          invitedBy: pending.invitedByName || net.ownerName,
          invitedAt: pending.createdAt || net.createdAt,
          status: 'pending',
        })
      }
    }
  }

  res.json({ networks, incomingInvites })
})

app.post('/api/care-networks', async (req, res) => {
  const user = await resolveCareNetworkAuth(req)
  if (!user) return res.status(401).json({ ok: false, message: 'Authentication required.' })

  const cleanName = String(req.body?.name || '').trim()
  if (cleanName.length < 2) {
    return res.status(400).json({
      ok: false,
      message: 'Please enter a Care Network name (at least 2 characters).',
    })
  }

  const db = readDb()
  db.careNetworks = db.careNetworks || []
  const colors = ['#164040', '#44632f', '#0e5273', '#7c4a15', '#4a154b']
  const ownedCount = db.careNetworks.filter((n) => n.ownerId === user.id).length
  const code = generateSecureInviteCode(db.careNetworks)
  const now = new Date().toISOString()
  const networkId = crypto.randomUUID()
  const initialPetIds = Array.isArray(req.body?.petIds) ? req.body.petIds : []

  const newNet = {
    id: networkId,
    name: cleanName,
    description: req.body?.description ? String(req.body.description).trim() : undefined,
    ownerId: user.id,
    ownerName: user.fullName,
    inviteCode: code,
    inviteCodeStatus: 'active',
    avatarColor: colors[ownedCount % colors.length],
    members: [
      {
        id: crypto.randomUUID(),
        networkId,
        userId: user.id,
        name: user.fullName,
        email: user.email || undefined,
        avatarUrl: user.avatarUrl,
        color: '#44632f',
        role: 'owner',
        memberType: 'family_member',
        status: 'active',
        isOwner: true,
        createdAt: now,
      },
    ],
    petIds: initialPetIds,
    createdAt: now,
    updatedAt: now,
  }

  db.careNetworks.push(newNet)
  writeDb(db)

  res.status(201).json({
    ok: true,
    networkId: newNet.id,
    name: newNet.name,
    inviteCode: code,
  })
})

app.post('/api/care-networks/join', async (req, res) => {
  const user = await resolveCareNetworkAuth(req)
  if (!user) return res.status(401).json({ ok: false, message: 'Authentication required.' })

  const normalized = normalizeInviteCodeServer(req.body?.code)
  if (normalized.length < 6) {
    return res.status(400).json({
      ok: false,
      reason: 'invalid_code',
      message: 'Please enter a valid Care Network invitation code.',
    })
  }

  const db = readDb()
  db.careNetworks = db.careNetworks || []

  const net = db.careNetworks.find(
    (n) => n.inviteCode && String(n.inviteCode).toUpperCase() === normalized,
  )
  if (!net) {
    return res.status(404).json({
      ok: false,
      reason: 'invalid_code',
      message: 'Invitation code not found. It may be invalid, regenerated, or revoked.',
    })
  }

  if (net.inviteCodeStatus !== 'active') {
    return res.status(400).json({
      ok: false,
      reason: 'revoked_code',
      message: 'This invitation code has been revoked by the network owner.',
    })
  }

  const existingRole = getMemberRoleInNetwork(net, user.id)
  if (existingRole) {
    return res.status(409).json({
      ok: false,
      reason: 'already_member',
      networkId: net.id,
      networkName: net.name,
      message: `You are already a member of "${net.name}".`,
    })
  }

  const colors = ['#44632f', '#164040', '#b5432f', '#8b6914', '#6b21a8', '#0e7490']
  const pendingIdx = (net.members || []).findIndex(
    (m) => m.status === 'invited' && user.email && (m.email || '').toLowerCase() === user.email,
  )

  if (pendingIdx >= 0) {
    net.members[pendingIdx] = {
      ...net.members[pendingIdx],
      userId: user.id,
      name: user.fullName,
      email: user.email || net.members[pendingIdx].email,
      avatarUrl: user.avatarUrl || net.members[pendingIdx].avatarUrl,
      status: 'active',
    }
  } else {
    net.members.push({
      id: crypto.randomUUID(),
      networkId: net.id,
      userId: user.id,
      name: user.fullName,
      email: user.email || undefined,
      avatarUrl: user.avatarUrl,
      color: colors[net.members.length % colors.length],
      role: 'member',
      memberType: 'family_member',
      status: 'active',
      isOwner: false,
      createdAt: new Date().toISOString(),
    })
  }

  net.updatedAt = new Date().toISOString()
  writeDb(db)

  res.json({
    ok: true,
    networkId: net.id,
    networkName: net.name,
  })
})

app.post('/api/care-networks/:id/regenerate-code', async (req, res) => {
  const user = await resolveCareNetworkAuth(req)
  if (!user) return res.status(401).json({ ok: false, message: 'Authentication required.' })

  const db = readDb()
  db.careNetworks = db.careNetworks || []
  const net = db.careNetworks.find((n) => n.id === req.params.id)
  if (!net) return res.status(404).json({ ok: false, message: 'Care Network not found.' })

  const role = getMemberRoleInNetwork(net, user.id)
  if (role !== 'owner' && role !== 'admin') {
    return res.status(403).json({
      ok: false,
      reason: 'unauthorized',
      message: 'Only the Network Owner or Admin can regenerate invitation codes.',
    })
  }

  const newCode = generateSecureInviteCode(db.careNetworks)
  net.inviteCode = newCode
  net.inviteCodeStatus = 'active'
  net.updatedAt = new Date().toISOString()
  writeDb(db)

  res.json({ ok: true, inviteCode: newCode, inviteCodeStatus: 'active' })
})

app.post('/api/care-networks/:id/revoke-code', async (req, res) => {
  const user = await resolveCareNetworkAuth(req)
  if (!user) return res.status(401).json({ ok: false, message: 'Authentication required.' })

  const db = readDb()
  db.careNetworks = db.careNetworks || []
  const net = db.careNetworks.find((n) => n.id === req.params.id)
  if (!net) return res.status(404).json({ ok: false, message: 'Care Network not found.' })

  const role = getMemberRoleInNetwork(net, user.id)
  if (role !== 'owner' && role !== 'admin') {
    return res.status(403).json({
      ok: false,
      reason: 'unauthorized',
      message: 'Only the Network Owner or Admin can revoke invitation codes.',
    })
  }

  net.inviteCode = null
  net.inviteCodeStatus = 'revoked'
  net.updatedAt = new Date().toISOString()
  writeDb(db)

  res.json({ ok: true, inviteCode: null, inviteCodeStatus: 'revoked' })
})

app.patch('/api/care-networks/:id', async (req, res) => {
  const user = await resolveCareNetworkAuth(req)
  if (!user) return res.status(401).json({ ok: false })

  const db = readDb()
  db.careNetworks = db.careNetworks || []
  const net = db.careNetworks.find((n) => n.id === req.params.id)
  if (!net) return res.status(404).json({ ok: false })

  const role = getMemberRoleInNetwork(net, user.id)
  if (role !== 'owner' && role !== 'admin') return res.status(403).json({ ok: false })

  if (req.body?.name !== undefined) net.name = String(req.body.name).trim()
  if (req.body?.description !== undefined) {
    net.description = String(req.body.description).trim() || undefined
  }
  if (Array.isArray(req.body?.petIds)) {
    net.petIds = Array.from(new Set(req.body.petIds.map(String)))
  }
  net.updatedAt = new Date().toISOString()
  writeDb(db)
  res.json({ ok: true })
})

app.delete('/api/care-networks/:id', async (req, res) => {
  const user = await resolveCareNetworkAuth(req)
  if (!user) return res.status(401).json({ ok: false })

  const db = readDb()
  db.careNetworks = db.careNetworks || []
  const net = db.careNetworks.find((n) => n.id === req.params.id)
  if (!net) return res.status(404).json({ ok: false })
  if (net.ownerId !== user.id) return res.status(403).json({ ok: false })

  db.careNetworks = db.careNetworks.filter((n) => n.id !== req.params.id)
  writeDb(db)
  res.json({ ok: true })
})

app.post('/api/care-networks/:id/members', async (req, res) => {
  const user = await resolveCareNetworkAuth(req)
  if (!user) return res.status(401).json({ ok: false, message: 'Authentication required.' })

  const db = readDb()
  db.careNetworks = db.careNetworks || []
  const net = db.careNetworks.find((n) => n.id === req.params.id)
  if (!net) return res.status(404).json({ ok: false, message: 'Care Network not found.' })

  const callerRole = getMemberRoleInNetwork(net, user.id)
  if (callerRole !== 'owner' && callerRole !== 'admin') {
    return res.status(403).json({ ok: false, message: 'Unauthorized.' })
  }

  const cleanEmail = String(req.body?.email || '').trim().toLowerCase()
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ ok: false, message: 'Valid email is required.' })
  }

  const duplicate = (net.members || []).find(
    (m) => m.status !== 'revoked' && (m.email || '').toLowerCase() === cleanEmail,
  )
  if (duplicate) {
    return res.status(409).json({
      ok: false,
      message:
        duplicate.status === 'active'
          ? `${cleanEmail} is already an active member of this Care Network.`
          : `A pending Member Invitation has already been sent to ${cleanEmail}.`,
    })
  }

  const colors = ['#44632f', '#164040', '#b5432f', '#8b6914', '#6b21a8', '#0e7490']
  const member = {
    id: crypto.randomUUID(),
    networkId: net.id,
    name: req.body?.name ? String(req.body.name).trim() : cleanEmail.split('@')[0],
    email: cleanEmail,
    color: colors[net.members.length % colors.length],
    role: req.body?.role || 'member',
    memberType: req.body?.memberType || 'family_member',
    status: 'invited',
    isOwner: false,
    invitedByName: user.fullName,
    createdAt: new Date().toISOString(),
  }
  net.members.push(member)
  writeDb(db)
  res.status(201).json({ ok: true, member })
})

app.patch('/api/care-networks/members/:memberId', async (req, res) => {
  const user = await resolveCareNetworkAuth(req)
  if (!user) return res.status(401).json({ ok: false })

  const db = readDb()
  db.careNetworks = db.careNetworks || []
  for (const net of db.careNetworks) {
    const member = (net.members || []).find((m) => m.id === req.params.memberId)
    if (!member) continue
    const callerRole = getMemberRoleInNetwork(net, user.id)
    if (callerRole !== 'owner' && !(callerRole === 'admin' && member.role !== 'owner' && member.role !== 'admin')) {
      return res.status(403).json({ ok: false })
    }
    if (req.body?.role && !member.isOwner) member.role = req.body.role
    if (req.body?.memberType) member.memberType = req.body.memberType
    writeDb(db)
    return res.json({ ok: true })
  }
  res.status(404).json({ ok: false })
})

app.delete('/api/care-networks/members/:memberId', async (req, res) => {
  const user = await resolveCareNetworkAuth(req)
  if (!user) return res.status(401).json({ ok: false })

  const db = readDb()
  db.careNetworks = db.careNetworks || []
  for (const net of db.careNetworks) {
    const member = (net.members || []).find((m) => m.id === req.params.memberId)
    if (!member) continue
    if (member.isOwner) return res.status(400).json({ ok: false })
    const callerRole = getMemberRoleInNetwork(net, user.id)
    const isSelf =
      member.userId === user.id ||
      (member.status === 'invited' && user.email && (member.email || '').toLowerCase() === user.email)
    if (!isSelf && callerRole !== 'owner' && !(callerRole === 'admin' && member.role !== 'admin')) {
      return res.status(403).json({ ok: false })
    }
    net.members = net.members.filter((m) => m.id !== req.params.memberId)
    writeDb(db)
    return res.json({ ok: true })
  }
  res.status(404).json({ ok: false })
})

app.post('/api/care-networks/invites/:memberId/accept', async (req, res) => {
  const user = await resolveCareNetworkAuth(req)
  if (!user) return res.status(401).json({ ok: false, message: 'Authentication required.' })

  const db = readDb()
  db.careNetworks = db.careNetworks || []
  for (const net of db.careNetworks) {
    const idx = (net.members || []).findIndex(
      (m) =>
        m.id === req.params.memberId &&
        m.status === 'invited' &&
        user.email &&
        (m.email || '').toLowerCase() === user.email,
    )
    if (idx === -1) continue
    if (getMemberRoleInNetwork(net, user.id)) {
      net.members.splice(idx, 1)
      writeDb(db)
      return res.json({ ok: true, networkId: net.id, networkName: net.name })
    }
    net.members[idx] = {
      ...net.members[idx],
      userId: user.id,
      name: user.fullName,
      email: user.email,
      avatarUrl: user.avatarUrl || net.members[idx].avatarUrl,
      status: 'active',
    }
    writeDb(db)
    return res.json({ ok: true, networkId: net.id, networkName: net.name })
  }
  res.status(404).json({ ok: false, message: 'Member Invitation not found.' })
})

// ── 5.1 FOODS & CUSTOM FOODS ──
app.get('/api/foods', (req, res) => {
  const db = readDb()
  res.json(db.customFoods || [])
})

app.post('/api/foods', (req, res) => {
  const db = readDb()
  const food = {
    ...req.body,
    id: generateId(),
    isCustom: true,
    verified: false,
    createdAt: new Date().toISOString(),
  }
  if (!db.customFoods) db.customFoods = []
  db.customFoods.unshift(food)
  writeDb(db)
  res.status(201).json(food)
})

app.delete('/api/foods/:id', (req, res) => {
  const db = readDb()
  if (!db.customFoods) db.customFoods = []
  db.customFoods = db.customFoods.filter((f) => f.id !== req.params.id)
  writeDb(db)
  res.json({ success: true, message: 'Custom food removed' })
})

// ── 6. MEALIE AI CONVERSATION ENGINE ──
const TOXIC_TRIGGERS = [
  { words: ['chocolate', 'tsokolate', 'cacao'], item: 'Chocolate', danger: 'high' },
  { words: ['onion', 'sibuyas', 'garlic', 'bawang', 'leek'], item: 'Onions / Garlic (Allium)', danger: 'high' },
  { words: ['grape', 'raisin', 'ubas', 'pasas'], item: 'Grapes / Raisins', danger: 'high' },
  { words: ['xylitol', 'sugar-free', 'sweetener'], item: 'Xylitol', danger: 'high' },
  { words: ['paracetamol', 'biogesic', 'ibuprofen', 'panadol', 'advil'], item: 'Human Painkillers', danger: 'emergency' },
  { words: ['lily', 'lilies', 'liryo'], item: 'Lilies (deadly to cats)', danger: 'emergency' },
  { words: ['alcohol', 'beer', 'wine', 'alak'], item: 'Alcohol', danger: 'high' },
  { words: ['coffee', 'kape', 'caffeine'], item: 'Caffeine', danger: 'high' },
]

app.post('/api/mealie/chat', (req, res) => {
  const { message, petContext } = req.body
  const q = (message || '').toLowerCase().trim()

  // 1. Check for emergency toxic substances
  for (const trigger of TOXIC_TRIGGERS) {
    if (trigger.words.some((w) => q.includes(w))) {
      return res.json({
        role: 'mealie',
        severity: 'emergency',
        content: `🚨 **EMERGENCY WARNING: ${trigger.item} is extremely toxic to pets!**\n\nIngestion can cause acute organ damage or toxicity. Do NOT induce vomiting without consulting a professional.\n\n**Immediate Action:** Please contact or proceed immediately to the nearest veterinary emergency clinic!`,
        actions: [
          { label: '🏥 Find Emergency Vet Clinic Now', type: 'link', value: '/#nearby-vets' },
          { label: '📞 Call PAWS Hotline: (02) 8475-1688', type: 'link', value: 'tel:0284751688' },
        ],
        timestamp: new Date().toISOString(),
      })
    }
  }

  // 2. Pet context
  const petName = petContext?.name ? `**${petContext.name}**` : 'your pet'
  const petSpecies = petContext?.species || 'pet'

  // Hydration first (so 'how much water' doesn't get hijacked by food portions!)
  if (q.includes('water') || q.includes('tubig') || q.includes('hydration') || q.includes('uhaw')) {
    return res.json({
      role: 'mealie',
      severity: 'info',
      content: `💧 **Daily Hydration Guideline:**\nThe veterinary standard for ${petSpecies}s is **~50 ml of fresh water per kg of body weight** daily.\n\nFor ${petName}, that is approximately **${petContext?.waterGoal || 500} ml per day**.\n\n💡 **Tip:** If ${petName} is a picky drinker, incorporating wet canned food or soaking kibble helps boost water intake!`,
      actions: [
        { label: '💧 Track Water Today', type: 'link', value: '/pet-wellness?tab=water' },
        { label: '🍲 View Food Options', type: 'link', value: '/food-library' },
      ],
      timestamp: new Date().toISOString(),
    })
  }

  // Vet cost check (so 'magkano magpa-vet' doesn't get hijacked by food portions!)
  if (q.includes('magkano magpa-vet') || q.includes('presyo ng vet') || q.includes('vet cost') || q.includes('consultation fee')) {
    return res.json({
      role: 'mealie',
      severity: 'info',
      content: `🏥 **Veterinary Consultation & Check-up Estimates (PH):**\n\n• **General Consultation:** ~₱300 – ₱700\n• **Core Vaccines (5-in-1 / 4-in-1):** ~₱450 – ₱800 per shot\n• **Anti-Rabies Shot:** ~₱250 – ₱450 (or free at your City Veterinary Office!)\n• **Deworming (Purga):** ~₱150 – ₱350 based on weight\n\nContact nearby veterinary clinics to confirm their specific consultation schedules.`,
      actions: [
        { label: '🏥 Find Nearby Vets', type: 'link', value: '/#nearby-vets' },
      ],
      timestamp: new Date().toISOString(),
    })
  }

  // Safe foods: chicken & rice
  if (q.includes('chicken') || q.includes('manok') || q.includes('rice') || q.includes('kanin') || q.includes('lugaw')) {
    return res.json({
      role: 'mealie',
      severity: 'info',
      content: `🍗 **Boiled Chicken & White Rice:**\n\nPlain boiled skinless chicken breast with soft white rice is one of the safest and most gentle bland meals for dogs and recovering cats!\n\n• **Preparation:** Boil in plain water without onions, garlic, soy sauce, or oil.\n• **Great for:** Soothing mild diarrhea or restoring appetite.`,
      actions: [
        { label: '🍲 Log Meal in Tracker', type: 'link', value: '/meal-tracker' },
        { label: '📖 Food Library', type: 'link', value: '/food-library' },
      ],
      timestamp: new Date().toISOString(),
    })
  }

  // Safe foods: eggs
  if (q.includes('egg') || q.includes('itlog')) {
    return res.json({
      role: 'mealie',
      severity: 'info',
      content: `🍳 **Cooked Eggs for Pets:**\n\nPlain cooked eggs (scrambled or hard-boiled) are a healthy, highly digestible protein source packed with amino acids and riboflavin for ${petName}.\n\n• **Important:** Cook plain with no oil, butter, salt, or onions. Avoid raw egg whites.`,
      actions: [
        { label: '🍲 Food Library', type: 'link', value: '/food-library' },
      ],
      timestamp: new Date().toISOString(),
    })
  }

  // Safe foods: kalabasa / pumpkin
  if (q.includes('kalabasa') || q.includes('pumpkin') || q.includes('squash')) {
    return res.json({
      role: 'mealie',
      severity: 'info',
      content: `🎃 **Kalabasa (Pumpkin / Squash):**\n\nPlain cooked kalabasa is a fantastic source of soluble fiber that soothes digestive upset, helping with both mild diarrhea and constipation in ${petSpecies}s!\n\n• **Serving:** Steam or boil soft, mash plain, and mix 1–2 spoonfuls with their meal.`,
      actions: [
        { label: '🍲 Food Library', type: 'link', value: '/food-library' },
      ],
      timestamp: new Date().toISOString(),
    })
  }

  // Symptoms: vomiting
  if (q.includes('vomit') || q.includes('suka') || q.includes('nagsuka')) {
    return res.json({
      role: 'mealie',
      severity: 'caution',
      content: `🤢 **Vomiting Advice for ${petName}:**\n\nIf it is a single isolated episode and ${petName} is active and alert, rest their stomach for 2 hours, offer small sips of water, then a bland meal of boiled chicken and white rice.\n\n🚨 **Rush to a vet immediately if:** vomiting repeatedly (3+ times), blood is present, swollen abdomen, or suspected toxic ingestion.`,
      actions: [
        { label: '🏥 Find Nearby Vets', type: 'link', value: '/#nearby-vets' },
      ],
      timestamp: new Date().toISOString(),
    })
  }

  // Symptoms: diarrhea
  if (q.includes('diarrhea') || q.includes('pagtatae') || q.includes('lbm')) {
    return res.json({
      role: 'mealie',
      severity: 'caution',
      content: `💩 **Diarrhea Care for ${petName}:**\n\nEnsure access to fresh drinking water to prevent dehydration. Feed a bland diet of boiled skinless chicken breast + soft white rice + 1 spoon of steamed kalabasa.\n\n🚨 **See a clinic right away if:** there is blood in the stool, black tarry color, or lasts over 24 hours.`,
      actions: [
        { label: '🏥 Find Nearby Vets', type: 'link', value: '/#nearby-vets' },
      ],
      timestamp: new Date().toISOString(),
    })
  }

  // Symptoms: ticks & fleas
  if (q.includes('garapata') || q.includes('pulgas') || q.includes('flea') || q.includes('tick')) {
    return res.json({
      role: 'mealie',
      severity: 'info',
      content: `🪲 **Ticks & Fleas (Garapata at Pulgas):**\n\nIn our Philippine climate, ticks and fleas transmit blood parasites (Ehrlichiosis). Veterinary oral chewables (such as NexGard, Bravecto, or Simparica) or topical spot-ons provide safe, month-long protection.\n\nWash pet bedding in hot water and clean outdoor resting spots!`,
      actions: [
        { label: '🏥 Find Nearby Vet Clinic', type: 'link', value: '/#nearby-vets' },
        { label: '🗓️ Care Schedule', type: 'link', value: '/care-schedule' },
      ],
      timestamp: new Date().toISOString(),
    })
  }

  // Greetings & Conversational
  if (q === 'hi' || q === 'hello' || q === 'kamusta' || q.startsWith('hi ') || q.startsWith('hello ')) {
    return res.json({
      role: 'mealie',
      severity: 'info',
      content: `Hello there! 🐾 I am **Mealie**, your AI Pet Nutrition & Care Assistant!\n\nI am ready to help you with advice tailored for ${petName} (${petSpecies}). Ask me about safe vs toxic foods, daily calories, water goals, or everyday wellness!`,
      actions: [
        { label: '🍫 Is chocolate safe?', type: 'chip', value: 'Is chocolate safe for dogs?' },
        { label: '🍗 Can pets eat chicken & rice?', type: 'chip', value: 'Can dogs eat chicken and rice?' },
        { label: '💧 How much water?', type: 'chip', value: 'How much water does my pet need?' },
      ],
      timestamp: new Date().toISOString(),
    })
  }

  // Gratitude
  if (q.includes('thank') || q.includes('salamat')) {
    return res.json({
      role: 'mealie',
      severity: 'info',
      content: `Walang anuman! 🐾 Always happy to support you and ${petName}. Give them a gentle hug and treat from Mealie! ❤️`,
      actions: [
        { label: '🍲 Food Library', type: 'link', value: '/food-library' },
      ],
      timestamp: new Date().toISOString(),
    })
  }

  // Feeding & Portion calculations
  if (q.includes('how much') || q.includes('portion') || q.includes('gaano karami') || q.includes('pakainin') || q.includes('calorie')) {
    return res.json({
      role: 'mealie',
      severity: 'info',
      content: `For ${petName} (${petContext?.weight ? `${petContext.weight} kg` : ''} ${petSpecies}), daily food intake depends on calculated Resting Energy Requirements (RER).\n\n💡 **Animeal Recommendation:**\n• Estimated target: **${petContext?.dailyCalorieTarget || '600–750'} kcal per day**\n• Divide portions across **2 to 3 balanced meals**\n• Adjust if ${petName} is unusually active or recovering.\n\nCheck your **Meal Tracker** to log meals with automatic portion calculation!`,
      actions: [
        { label: '🍲 Open Meal Tracker', type: 'link', value: '/meal-tracker' },
        { label: '📖 Explore Food Library', type: 'link', value: '/food-library' },
      ],
      timestamp: new Date().toISOString(),
    })
  }

  // General helpful response
  res.json({
    role: 'mealie',
    severity: 'info',
    content: `Kamusta! I hear your question: *"${message}"*.\n\nI can help review food safety for ${petName}, calculate daily calorie and water targets, or guide you on when to visit the clinic.\n\nTry asking me:\n• *"Pwede ba ang manok at kanin sa alaga ko?"*\n• *"How much water does my pet need?"*\n• *"Is chocolate or garlic safe?"*`,
    actions: [
      { label: '🍗 Safe Whole Foods', type: 'chip', value: 'Can dogs eat chicken and rice?' },
      { label: '🍲 View Food Library', type: 'link', value: '/food-library' },
      { label: '🏥 Find Nearby Vets', type: 'link', value: '/#nearby-vets' },
    ],
    timestamp: new Date().toISOString(),
  })
})

// ── 7. SERVER-SIDE GEMINI AI PROXY ──
app.post('/api/ai/chat', handleAiChat)
app.post('/api/ai/scan', handleAiScan)
app.post('/api/ai/analyze-text', handleAiAnalyzeText)
app.post('/api/ai/transcribe', handleAiTranscribe)

// Global error handling middleware (avoids leaking stack traces in production)
app.use((err, req, res, _next) => {
  console.error('API Error:', err.message)
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production' ? 'An unexpected server error occurred.' : err.message,
  })
})

// Start Express Server
app.listen(PORT, () => {
  console.log(`🐾 Animeal Backend Server running on http://localhost:${PORT}`)
})

