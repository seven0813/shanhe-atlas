import {
  ArrowRight,
  ListVideo,
  LoaderCircle,
  RotateCcw,
  Video,
  VideoOff,
  Volume2,
  VolumeOff,
} from 'lucide-react'
import { atlas, useAtlasStore as useAtlas } from '../store/useAtlasStore'
import { playlist, usePlayback } from '../store/battlePlayback'
import { categories, type CampaignScript } from '../types/campaign'
import './broadcast.css'

export function BroadcastControls({ c, finished }: { c: CampaignScript; finished: boolean }) {
  const auto = useAtlas((s) => s.auto)
  const busy = useAtlas((s) => s.busy)
  const playing = useAtlas((s) => s.playing)
  const campaigns = useAtlas((s) => s.data.campaigns)
  const { series, speech, notice } = usePlayback()
  const list = playlist(c, campaigns)
  const voiceOn = speech !== 'off'
  const voiceTitle = voiceOn ? '关闭语音朗读' : '语音朗读 · 播放时跟随字幕朗读'
  const done = !!list && finished
  return (
    <div className={'broadcast' + (done ? ' complete' : '')} aria-label="战役演播设置">
      {list && (
        <div className="series-status">
          {done ? (
            <button
              className="next-battle"
              disabled={busy}
              aria-label={list.next ? '下一场关联战役 · ' + list.next.title : '专题完结 · 重新连播'}
              title={
                list.next ? '下一场关联战役 · ' + list.next.title : '专题已完结，从第一场重新连播'
              }
              onClick={() => {
                if (!list.next) usePlayback.setState({ series: true })
                void atlas().enter((list.next ?? list.first).id)
              }}
            >
              {list.next ? (
                <>
                  下一场 <b>{list.next.title}</b> <ArrowRight size={14} />
                </>
              ) : (
                <>
                  <RotateCcw size={13} /> 专题完结 · 重新连播
                </>
              )}
            </button>
          ) : (
            <span>
              {categories[c.category]} · {list.index + 1} / {list.count}
              {series && <strong>{playing ? '连播中' : '连播已暂停'}</strong>}
            </span>
          )}
        </div>
      )}
      <div className="broadcast-actions">
        <button
          className={'auto ' + (auto ? 'on' : '')}
          title="自动运镜"
          aria-label="自动运镜"
          aria-pressed={auto}
          onClick={() => {
            atlas().set({ auto: !auto })
            atlas().reset()
          }}
        >
          {auto ? <Video /> : <VideoOff />}
          <span>
            <i>自动</i>运镜
          </span>
        </button>
        <button
          className={'speech-toggle ' + (voiceOn ? 'on' : '')}
          title={voiceTitle}
          aria-label="语音朗读"
          aria-pressed={voiceOn}
          onClick={() => usePlayback.setState({ speech: voiceOn ? 'off' : 'waiting', notice: '' })}
        >
          {speech === 'waiting' ? <LoaderCircle /> : voiceOn ? <Volume2 /> : <VolumeOff />}
          <span>
            <i>语音</i>
            {speech === 'waiting' ? '加载' : '朗读'}
          </span>
        </button>
        {list && (
          <button
            className={'series-toggle ' + (series ? 'on' : '')}
            title={series ? '关闭整篇连播' : '整篇连播 · 从当前场次播至专题结束'}
            aria-label="整篇连播"
            aria-pressed={series}
            onClick={() => {
              usePlayback.setState({ series: !series })
              if (!series && finished && !busy) void atlas().enter((list.next ?? list.first).id)
            }}
          >
            <ListVideo />
            <span>
              <i>整篇</i>连播
            </span>
          </button>
        )}
      </div>
      {notice && (
        <div className="speech-notice panel" role="status">
          {notice}
        </div>
      )}
    </div>
  )
}
