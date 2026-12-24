import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const path = 'src/App.jsx'
const original = readFileSync(path, 'utf8')

const source = original
  .replaceAll('\r\n', '\n')
  .trimEnd()

const hash = createHash('sha256')
  .update(source)
  .digest('hex')

if (
  hash !==
  'ad154f62e20062161a36158cd61a67febdb820c41162acfc959710da032bfe7e'
) {
  throw Error(
    'App.jsx differs from the uploaded version. No changes made.'
  )
}

const lines = source.split('\n')

function edit(first, last, code = '') {
  lines.fill(null, first - 1, last)
  lines[first - 1] = code
}

// NEW ICON LIBRARY

edit(14, 39, `
import {
  Play,
  ArrowRight,
  ArrowUpRight,
  Menu,
  X,
  LayoutDashboard,
  AudioLines,
  DollarSign,
  Zap,
  Settings2,
  LogOut,
  Users,
  Eye,
  Video,
  Globe,
  Star,
  ChevronRight,
  ArrowLeftRight,
  Lock,
  Check,
  EyeOff,
  Sparkles,
  RefreshCw
} from 'lucide-react'

import './studio.css'

const Icon = {
  Play,
  ArrowRight,
  ArrowUpRight,
  Menu,
  X,
  Grid: LayoutDashboard,
  Brain: AudioLines,
  Dollar: DollarSign,
  Zap,
  Settings: Settings2,
  LogOut,
  Users,
  Eye,
  Video,
  Globe,
  Star,
  ChevronRight,
  Switch: ArrowLeftRight,
  Lock,
  Check,
  EyeOn: Eye,
  EyeOff,
  Spark: Sparkles,
`)

// Preserve existing social media brand icons.

edit(58, 145)

// OPTIMIZED NUMBER ANIMATIONS

edit(156, 156, `
    const numericValue = Number(value) || 0

    if (
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDisplay(numericValue)
      return
    }

    const speed = Math.min(duration, 650)
`)

// NEW SOCIALDASH LOGO

edit(176, 189, `
        <svg
          width="25"
          height="25"
          viewBox="0 0 32 32"
          fill="none"
        >
          <path
            d="M5 13v6M10 8v16M15 5v22"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          <path
            d="M20 8 30 16 20 24Z"
            fill="currentColor"
          />
        </svg>
`)

// NEW LANDING PAGE CONTENT

edit(428, 428, `
              YOUTUBE / CREATOR STUDIO
`)

edit(431, 440, `
            <h1>
              Know what
              <span>clicks.</span>
            </h1>

            <p className="hero-description">
              Track your channel, see what viewers are saying
              and price your next sponsorship in one studio.
            </p>
`)

edit(444, 444, `
                Open my studio
`)

edit(449, 449, `
                Take a tour
`)

// REMOVE HARDCODED GROWTH PERCENTAGES

edit(902, 902)

// SMOOTHER CHART ANIMATION

edit(922, 922, `
  responsive: true,

  animation:
    matchMedia('(prefers-reduced-motion: reduce)').matches
      ? false
      : { duration: 450 },
`)

// FAST AUTHENTICATION FLOW

edit(984, 1017, `
  const [syncing, setSyncing] = useState(false)

  const [problem, setProblem] = useState('')

  const [analysisError, setAnalysisError] = useState('')

  const [revision, refresh] = React.useReducer(
    n => n + 1,
    0
  )

  const uid = user?.uid

  useEffect(() => {
    let active = true

    setWorkspace(null)
    setChannelId('')
    setStats(null)
    setHistory([])
    setNlp(null)
    setTab('dashboard')
    setTempId('')
    setIsSettingsOpen(false)
    setIsLoading(false)

    if (!uid) {
      if (authWasReady.current) {
        setShowLanding(false)
      }

      return
    }

    authWasReady.current = true

    setShowLanding(false)
    setLoadingMsg('Opening your studio…')
    setIsLoading(true)

    getDoc(
      doc(db, 'users', uid, 'profile', 'youtube')
    )
      .then(snap => {
        if (!active) return

        const id = snap.data()?.accountId

        if (id) {
          setChannelId(id)
          setWorkspace('youtube')
        }
      })
      .catch(() => {
        if (active) {
          toast.error(
            'Could not read your saved channel. Select YouTube to retry.'
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }

  }, [uid])
`)

// NON-BLOCKING ANALYTICS ENGINE

edit(1029, 1207, `
  async function request(route, id, signal) {
    if (!API_URL) {
      throw Error('Missing API URL')
    }

    const url =
      API_URL.replace(/\\/$/, '') +
      '/api/' +
      route +
      '/' +
      encodeURIComponent(id)

    const response = await fetch(url, {
      signal: AbortSignal.any([
        signal,
        AbortSignal.timeout(60000)
      ])
    })

    if (!response.ok) {
      throw Error('HTTP ' + response.status)
    }

    const data = await response.json()

    if (data?.error) {
      throw Error(data.error)
    }

    return data
  }

  useEffect(() => {
    if (!uid || !workspace || !channelId) return

    const controller = new AbortController()

    const { signal } = controller

    setSyncing(true)
    setProblem('')
    setNlp(null)
    setAnalysisError('')

    async function sync() {
      try {
        const data = await request(
          'youtube',
          channelId,
          signal
        )

        if (signal.aborted) return

        // Display statistics immediately.

        setStats(data)

        // Load history after the newest snapshot is saved.

        const rows = await request(
          'history',
          channelId,
          signal
        )

        if (!signal.aborted) {
          setHistory(
            Array.isArray(rows) ? rows : []
          )
        }

      } catch (err) {
        if (!signal.aborted) {
          setProblem(
            !API_URL
              ? 'Set VITE_API_URL in your frontend environment.'
              : err.message === 'Channel not found'
                ? 'Check the channel ID in Configuration.'
                : 'Sync incomplete. Check your connection and retry.'
          )
        }

      } finally {
        if (!signal.aborted) {
          setSyncing(false)
        }
      }
    }

    sync()

    return () => controller.abort()

  }, [
    uid,
    workspace,
    channelId,
    revision,
    API_URL
  ])

  // Load comment analysis only when required.

  const uploads = stats?.uploads_id

  useEffect(() => {
    if (
      !uid ||
      !workspace ||
      tab !== 'nlp' ||
      !uploads ||
      nlp ||
      syncing
    ) return

    const controller = new AbortController()

    const { signal } = controller

    setAnalysisError('')

    request('nlp', uploads, signal)
      .then(data => {
        if (signal.aborted) return

        if (data.total_analyzed) {
          setNlp(data)
        } else {
          setAnalysisError(
            'No comments available for the latest video.'
          )
        }
      })
      .catch(() => {
        if (!signal.aborted) {
          setAnalysisError(
            'Comments unavailable. Try syncing again.'
          )
        }
      })

    return () => controller.abort()

  }, [
    uid,
    workspace,
    tab,
    uploads,
    nlp,
    syncing,
    revision
  ])
`)

// WORKSPACE SELECTION

edit(1224, 1224, `
        setIsLoading(false)
`)

edit(1264, 1265, `
    setStats(null)
    setHistory([])
    setNlp(null)
    setTab('dashboard')
    setIsLoading(false)
    refresh()
`)

// REAL SUBSCRIBER CHANGE CHART

edit(1298, 1313, `
  const weeklyBarChart = useMemo(() => ({
    labels: history.slice(1).map(h =>
      new Date(h.timestamp).toLocaleString()
    ),

    datasets: [{
      label: 'Subscriber change',

      data: history.slice(1).map(
        (h, i) =>
          h.subscribers - history[i].subscribers
      ),

      backgroundColor: '#55ddca',
      borderRadius: 6
    }]

  }), [history])
`)

// REMOVE HARDCODED RADAR SCORES

edit(1331, 1342)

// REFRESH BUTTON

edit(1517, 1517, `
          <button
            className="force-sync"
            aria-label="Refresh channel"
            disabled={syncing}
            onClick={() => refresh()}
          >
            <RefreshCw size={16} />

            {syncing ? 'Syncing…' : 'Refresh'}
          </button>
`)

// PROGRESSIVE LOADING AND SKELETONS

edit(1520, 1520, `
        <div className="dashboard-content" key={tab}>

          {problem && (
            <p
              role="alert"
              className="studio-note"
            >
              {problem}
            </p>
          )}

          {!stats && !problem && (
            <div role="status">

              <p className="studio-note">
                Fetching channel statistics…
              </p>

              <div className="dashboard-stats-grid">
                {[1, 2, 3, 4].map(i => (
                  <div
                    key={i}
                    className="studio-skeleton"
                  />
                ))}
              </div>

            </div>
          )}

          {tab === 'nlp' && stats && !nlp && (
            <p
              className="studio-note"
              role="status"
            >
              {analysisError || (
                !uploads
                  ? 'No uploads found.'
                  : syncing
                    ? 'Syncing channel…'
                    : 'Reading comments on your latest video…'
              )}
            </p>
          )}
`)

// UPDATED HISTORY PANEL

edit(1533, 1534, `
                    <div>
                      <strong>Subscriber history</strong>

                      <span>
                        Recorded changes in your channel total
                      </span>
                    </div>
`)

edit(1536, 1536, `
                  {history.length ? (
                    <div className="dash-chart">
                      <Line
                        data={velocityChart}
                        options={CHART_DEFAULTS}
                      />
                    </div>
                  ) : (
                    <p className="studio-note">
                      {syncing
                        ? 'Loading…'
                        : 'No history yet.'}
                    </p>
                  )}
`)

edit(1540, 1541, `
                  <div className="dash-panel-header">
                    <div>
                      <strong>Net subscribers</strong>

                      <span>
                        Between recorded changes
                      </span>
                    </div>
                  </div>

                  {history.length > 1 ? (
                    <div className="dash-chart">
                      <Bar
                        data={weeklyBarChart}
                        options={CHART_DEFAULTS}
                      />
                    </div>
                  ) : (
                    <p className="studio-note">
                      Changes appear after two snapshots.
                    </p>
                  )}
`)

// REAL CHANNEL AVERAGE

edit(1546, 1549, `
                <div className="dash-panel glass-card studio-focus">

                  <span className="panel-eyebrow">
                    CHANNEL AVERAGE
                  </span>

                  <h2>
                    {stats.videos
                      ? Math.round(
                          stats.views / stats.videos
                        ).toLocaleString()
                      : '—'}
                  </h2>

                  <p>Views per published video</p>

                </div>
`)

// AUDIENCE AI CARD

edit(1559, 1559, `
                {!nlp ? (
                  <button
                    className="dash-panel glass-card studio-focus"
                    onClick={() => setTab('nlp')}
                  >
                    <AudioLines size={30} />

                    <h3>Audience AI</h3>

                    <p>Analyze recent comments →</p>
                  </button>
                ) : (
`)

// FINAL CLEANUP

const result = lines
  .filter(x => x !== null)
  .join('\n')
  .replace(
    '(time - start) / duration',
    '(time - start) / speed'
  )
  .replaceAll('VADER', 'TextBlob')
  .replaceAll('#ff2d1b', '#a78bfa')
  .replaceAll('255,45,27', '167,139,250')
  .replaceAll('#52525b', '#aaa8bf')
  .replace('pointRadius: 0', 'pointRadius: 3')
  .replace('LIVE SYNC', 'STUDIO PREVIEW')
  .replace('Live synced', 'Connected')
  .replace('Live updates', 'YouTube channel')
  .replace('True omni reach', 'Estimated reach')
  .replace('Projected audience', 'Subscribers × 1.35')
  .replace('Industry CPM base', 'Assumed CPM')
  .replace(
    'Syncing your latest SocialDash intelligence.',
    'Checking your channel connection.'
  )

// BACKUP ORIGINAL APPLICATION

writeFileSync(
  path + '.bak',
  original,
  { flag: 'wx' }
)

writeFileSync(path, result)

console.log('SocialDash Creator Studio installed successfully.')