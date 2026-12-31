import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSchedule } from './schedule'

const config = { primary: true, background: true, primaryMs: 1000, backgroundMs: 5000 }
function fixture(now?: () => number) {
  const calls: string[] = []
  let done: () => void
  function work(type: string) {
    calls.push(type)
    return new Promise<void>(resolve => { done = resolve })
  }
  const owner = {
    observe: () => work('primary'),
    observeValidation: () => work('check'),
    observeBackground: () => work('map'),
    cancelPending: vi.fn(),
  }
  const completed = vi.fn()
  const schedule = createSchedule(owner, completed, now)
  return { calls, completed, owner, schedule, finish: () => done() }
}

describe('completion-based telemetry scheduling', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('checks one relevant region after primary, skips catch-up, drains cancelled checks', async () => {
    const { schedule, finish, owner, calls } = fixture()
    schedule.start({ ...config, validation: true })
    await vi.advanceTimersByTimeAsync(1)
    finish()
    await vi.advanceTimersByTimeAsync(1)
    expect(calls).toEqual(['primary', 'check'])
    schedule.start({ ...config, validation: true, primary: false, background: false })
    expect(owner.cancelPending).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(70000)
    expect(calls).toHaveLength(2)
    finish()
    await vi.advanceTimersByTimeAsync(1)
    expect(calls).toHaveLength(3)
    finish()
    await vi.advanceTimersByTimeAsync(29999)
    expect(calls).toHaveLength(3)
    await vi.advanceTimersByTimeAsync(1)
    expect(calls).toHaveLength(4)
    schedule.stop()
  })

  it('reports lateness from the chosen due time without shortening the next delay', async () => {
    let ms = 100
    const { schedule, finish, completed, calls } = fixture(() => ms)
    schedule.start(config)
    ms += 75
    await vi.advanceTimersByTimeAsync(0)
    ms += 40
    finish()
    await vi.advanceTimersByTimeAsync(1)
    expect(completed).toHaveBeenCalledWith(false, 75)
    expect(calls).toEqual(['primary', 'map'])
    ms += 30
    finish()
    await vi.advanceTimersByTimeAsync(1)
    expect(completed).toHaveBeenCalledWith(true, 115)
    schedule.stop()
  })

  it('drains superseded background work before starting the newest high-priority selection', async () => {
    const { calls, completed, owner, schedule, finish } = fixture()
    schedule.start({ ...config, primary: false })
    await vi.advanceTimersByTimeAsync(0)
    expect(calls).toEqual(['map'])
    schedule.start(config)
    schedule.start({ ...config, background: false })
    expect(owner.cancelPending).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(50000)
    expect(calls).toEqual(['map'])
    finish()
    await vi.advanceTimersByTimeAsync(1)
    expect(calls).toEqual(['map', 'primary'])
    expect(completed).not.toHaveBeenCalled()
    schedule.stop()
    finish()
    await vi.advanceTimersByTimeAsync(60000)
    expect(vi.getTimerCount()).toBe(0)
    expect(calls).toHaveLength(2)
  })

  it('prioritizes overdue selected reads after suspension and never queues missed ticks', async () => {
    const { calls, schedule, finish } = fixture()
    schedule.start(config)
    await vi.advanceTimersByTimeAsync(0)
    expect(calls).toEqual(['primary'])
    finish()
    await vi.advanceTimersByTimeAsync(1)
    expect(calls).toEqual(['primary', 'map'])
    finish()
    await vi.advanceTimersByTimeAsync(1)
    vi.advanceTimersByTime(998)
    expect(calls.at(-1)).toBe('primary')
    await vi.advanceTimersByTimeAsync(80000)
    expect(calls).toHaveLength(3)
    finish()
    await vi.advanceTimersByTimeAsync(1)
    expect(calls).toEqual(['primary', 'map', 'primary', 'map'])
    schedule.stop()
    finish()
  })

  it('does not turn a fractionally early timer into an extra background read', async () => {
    let ms = 0
    const { calls, schedule, finish } = fixture(() => ms)
    schedule.start(config)
    await vi.advanceTimersByTimeAsync(0)
    finish()
    await vi.advanceTimersByTimeAsync(1)
    finish()
    await vi.advanceTimersByTimeAsync(1)
    ms = 999.9
    await vi.advanceTimersByTimeAsync(998)
    expect(calls).toEqual(['primary', 'map'])
    ms = 1000
    await vi.advanceTimersByTimeAsync(1)
    expect(calls).toEqual(['primary', 'map', 'primary'])
    schedule.stop()
    finish()
  })

  it.each([2, 5, 10])('waits %s seconds from completion with no backlog', async seconds => {
    const { calls, schedule, finish } = fixture()
    schedule.start({ ...config, primary: false, backgroundMs: seconds * 1000 })
    await vi.advanceTimersByTimeAsync(3000)
    expect(calls).toEqual(['map'])
    finish()
    await vi.advanceTimersByTimeAsync(seconds * 1000 - 1)
    expect(calls).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(calls).toHaveLength(2)
    schedule.stop()
    finish()
  })
})
