import { useEffect } from 'react'
import { atlas, useAtlasStore } from '../store/useAtlasStore'
import { holdForSpeech, usePlayback } from '../store/battlePlayback'
import { activeLine } from '../utils/commentary'
import type { CampaignPhase } from '../types/campaign'

type Cue = CampaignPhase['commentary'][number]

function selectChinese(voices: SpeechSynthesisVoice[]) {
  const chinese = voices.filter((v) => /^(zh|cmn|yue)([-_]|$)/i.test(v.lang))
  const score = (v: SpeechSynthesisVoice) =>
    Number(v.localService) * 4 +
    Number(/^(cmn|zh[-_](cn|hans))/i.test(v.lang)) * 2 +
    Number(v.default)
  return chinese.sort((a, b) => score(b) - score(a))[0]
}

// Subscribe outside the drawer so narration also follows collapsed and fullscreen views.
export function useBattlePlayback() {
  useEffect(() => {
    let voice: SpeechSynthesisVoice | undefined
    let synth: SpeechSynthesis | undefined
    let current: SpeechSynthesisUtterance | undefined
    let last: Cue | undefined
    let deadline: number, loading: number, message: number

    function stop() {
      last = undefined
      holdForSpeech()
      clearTimeout(deadline)
      if (!current) return
      current.onstart = current.onend = current.onerror = null
      current = undefined
      try {
        synth?.cancel()
      } catch {
        // The native service may have been shut down during playback.
      }
    }

    function unavailable(notice: string) {
      usePlayback.setState({ speech: 'off', notice })
      clearTimeout(message)
      message = window.setTimeout(() => usePlayback.setState({ notice: '' }), 4500)
    }

    function sync() {
      const s = atlas()
      if (!voice || !synth || !s.campaign || s.busy || !s.playing || document.hidden) {
        if (last) stop()
        return
      }
      const phase = s.campaign.phases[s.phase]
      const index = activeLine(s)
      const cue = phase.commentary[index]
      if (cue === last) return
      stop()
      last = cue
      const until = phase.commentary[index + 1]?.at ?? 1
      const seconds = ((until - cue.at) * phase.durationMs) / 1000
      try {
        const utterance = new SpeechSynthesisUtterance(cue.text)
        current = utterance
        utterance.voice = voice
        utterance.lang = voice.lang
        // Estimate a natural Mandarin pace and let the clock wait if a voice runs long.
        utterance.rate = Math.min(
          1.85,
          Math.max(0.85, (cue.text.length * s.speed) / (4.3 * seconds)),
        )
        utterance.onend = () => {
          if (current !== utterance) return
          current = undefined
          clearTimeout(deadline)
          holdForSpeech()
        }
        utterance.onerror = () => {
          if (current === utterance) unavailable('中文朗读失败，可检查系统语音后重试')
        }
        holdForSpeech(Math.max(s.progress, until - 0.002))
        // Limit startup delays separately from missing "end" events.
        const timeout = () => {
          if (current === utterance) unavailable('语音未响应，已恢复字幕演播')
        }
        deadline = window.setTimeout(timeout, 6000)
        utterance.onstart = () => {
          if (current !== utterance) return
          clearTimeout(deadline)
          deadline = window.setTimeout(timeout, 15000)
        }
        synth.speak(utterance)
      } catch {
        unavailable('当前浏览器无法朗读，请检查系统语音')
      }
    }

    function findVoice() {
      if (usePlayback.getState().speech !== 'waiting') return
      try {
        voice = selectChinese(synth!.getVoices())
        if (voice) usePlayback.setState({ speech: 'on' })
      } catch {
        unavailable('无法读取语音列表，请检查浏览器设置')
      }
    }

    function stopLoading() {
      clearTimeout(loading)
      synth?.removeEventListener?.('voiceschanged', findVoice)
    }

    const unsubscribe = usePlayback.subscribe(({ speech }, before) => {
      if (before.speech === speech) return
      stopLoading()
      if (speech === 'off') {
        voice = undefined
        stop()
      } else if (speech === 'on') sync()
      else {
        try {
          synth = window.speechSynthesis
          if (!synth?.speak || !synth.cancel || !window.SpeechSynthesisUtterance) {
            unavailable('当前浏览器不支持语音朗读，仍可阅读字幕')
            return
          }
          synth.addEventListener?.('voiceschanged', findVoice)
          loading = window.setTimeout(() => {
            findVoice()
            if (!voice) unavailable('未找到中文语音，请在系统设置中添加中文朗读声音')
          }, 1800)
          findVoice()
        } catch {
          unavailable('当前浏览器无法使用语音朗读')
        }
      }
    })

    const detach = useAtlasStore.subscribe((s, prev) => {
      if (s.campaign !== prev.campaign) {
        stop()
        if (!s.campaign) usePlayback.setState({ series: false, speech: 'off', notice: '' })
        else if (s.campaign.category !== prev.campaign?.category)
          usePlayback.setState({ series: false })
      } else if (s.progress < prev.progress) stop()
      if (voice) sync()
    })
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('pagehide', stop)
    window.addEventListener('pageshow', sync)
    return () => {
      stop()
      stopLoading()
      clearTimeout(message)
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pagehide', stop)
      window.removeEventListener('pageshow', sync)
      unsubscribe()
      detach()
      usePlayback.setState({ speech: 'off', notice: '' })
    }
  }, [])
}
