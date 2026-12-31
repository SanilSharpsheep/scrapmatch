import { Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { planCombine, StoreProblem } from '../data/rules'
import { describeProblems, describeTransfer, MAX_FILE_BYTES, MAX_PIECES, readList, TransferProblem, writeList } from '../data/transfer'
import { describeMerge, type MergeReport, type TeamState } from '../domain/merge'
import { focusSoon } from '../lib/hooks'
import { Dialog } from './Dialog'
import type { Stock, StockInput } from '../domain/types'

interface Props {
  list: TeamState
  onCombine: (theirs: TeamState, reviewed: TeamState) => Promise<MergeReport>
  onAddMany: (pieces: StockInput[]) => Promise<{ added: Stock[]; skipped: string[] }>
  onDone: (text: string, problem?: boolean) => void
}

interface Review {
  before: TeamState
  incoming: TeamState
  report: MergeReport
  problems: string
}

const changes = {
  added: 'Add',
  updated: 'Update details',
  nowUsed: 'Mark used',
  nowAvailable: 'Restore to stock',
  nowMissing: 'Set aside as not found',
  nowFound: 'Put back on the rack',
  removed: 'Delete',
  lostCut: 'Remove leftovers from canceled cuts',
  leftoverUsed: 'Leftover already used, so check the rack',
  sameId: 'Skip duplicate IDs',
  usedTwice: 'Count only the earlier cut',
} satisfies Record<keyof MergeReport, string>

const categories = Object.keys(changes) as (keyof MergeReport)[]

/** Save the list to a file on one device and combine it with the list on another. */
export function ShareList({ list, onCombine, onAddMany, onDone }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const [review, setReview] = useState<Review>()
  const cancelReview = () => {
    setReview(undefined)
    focusSoon('combine-lists')
  }

  const save = async () => {
    setBusy(true)
    try {
      const file = new Blob([await writeList(list)], { type: 'application/json' })
      if (file.size > MAX_FILE_BYTES) {
        throw new TransferProblem('This list exceeds the 60 MB import limit. Remove some photos and try again.')
      }
      const link = document.createElement('a')
      const url = URL.createObjectURL(file)
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
      link.href = url
      link.download = `scrapmatch-list-${new Date().toLocaleDateString('sv-SE')}.json`
      link.click()
      if (list.stock.length > MAX_PIECES) {
        onDone(`Saved, but ScrapMatch can only open lists of up to ${MAX_PIECES.toLocaleString('en-US')} pieces, and this one has more.`, true)
      }
    } catch (error) {
      onDone(error instanceof TransferProblem ? error.message : 'Could not prepare the file. Your list is unchanged. Try again.', true)
    } finally {
      setBusy(false)
    }
  }

  const reportFailure = (error: unknown) => {
    const known = error instanceof TransferProblem || error instanceof StoreProblem
    onDone(known ? error.message : 'That file could not be read. Nothing was changed.', true)
  }

  const apply = async ({ before, incoming, problems }: Review) => {
    setBusy(true)
    try {
      const { text, needsAttention } = describeMerge(await onCombine(incoming, before))
      onDone([text, problems].filter(Boolean).join(' '), needsAttention || problems !== '')
    } catch (error) {
      reportFailure(error)
    } finally {
      setReview(undefined)
      setBusy(false)
    }
  }

  const open = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      if (file.size > MAX_FILE_BYTES) throw new TransferProblem('That file is larger than 60 MB. Nothing was changed.')
      const read = await readList(await file.text())
      if (read.team) {
        const { report } = planCombine(list, read.team)
        const pending = { before: list, incoming: read.team, report, problems: describeProblems(read) }
        if (pending.problems || categories.some((key) => key !== 'added' && report[key].some((id) => key !== 'nowMissing' || !report.added.includes(id)))) {
          setReview(pending)
        } else {
          await apply(pending)
        }
      } else {
        const { added, skipped } = await onAddMany(read.pieces)
        onDone(describeTransfer(added.length, skipped, read), added.length === 0)
      }
    } catch (error) {
      reportFailure(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel move" aria-labelledby="move-title">
      <div>
        <h2 id="move-title">Share this list with your team</h2>
        <p className="quiet">
          Save a file and send it to a teammate. They choose "Combine with a file" and send theirs back. The newest
          details win, and a piece anyone used stays used. Files include photos, locations and cut history. Share only with your team.
        </p>
      </div>
      <div className="button-row">
        <button type="button" className="button" disabled={busy || (!list.stock.length && !list.removed.length)} onClick={() => void save()}>
          <Download size={18} aria-hidden="true" /> Save list to a file
        </button>
        <button type="button" id="combine-lists" className="button" disabled={busy} onClick={() => input.current?.click()}>
          <Upload size={18} aria-hidden="true" /> Combine with a file
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        className="visually-hidden"
        tabIndex={-1}
        aria-label="ScrapMatch file"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          void open(file)
        }}
      />
      {review && (
        <Dialog title="Review team changes" onClose={() => { if (!busy) cancelReview() }}>
          <p>Check these changes before applying them to this device. You can cancel to keep your list as it is.</p>
          <dl className="summary review-list">
            {categories.map((key) => review.report[key].length > 0 && (
              <div key={key}>
                <dt>{changes[key]} ({review.report[key].length})</dt>
                <dd>{review.report[key].join(', ')}</dd>
              </div>
            ))}
          </dl>
          {review.problems && <p className="notice notice-warning">{review.problems}</p>}
          <div className="dialog-actions">
            <button type="button" className="button" disabled={busy} onClick={cancelReview}>Cancel</button>
            <button type="button" className="button primary" disabled={busy} onClick={() => void apply(review)}>
              {busy ? 'Applying changes' : 'Apply changes'}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
