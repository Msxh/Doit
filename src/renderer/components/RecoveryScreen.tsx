import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArchiveRestore, Power, RotateCcw } from 'lucide-react'
import { unwrap } from '../api'

export default function RecoveryScreen() {
  const backups = useQuery({ queryKey: ['recovery-backups'], queryFn: async () => unwrap(await window.doit.backup.list()) })
  return (
    <main className="recovery-screen">
      <div className="recovery-card">
        <span className="recovery-icon"><AlertTriangle size={30} /></span>
        <p className="eyebrow">安全恢复模式</p>
        <h1>本地数据库需要恢复</h1>
        <p className="recovery-copy">Doit 检测到数据完整性异常，因此没有继续写入。请选择一个最近的自动备份恢复，现有文件不会被静默修改。</p>
        <div className="recovery-list">
          {backups.isLoading ? <div className="search-loading"><span className="spinner" />正在读取备份</div> : backups.data?.length ? backups.data.slice(0, 6).map((backup) => (
            <button key={backup.fileName} onClick={() => { if (window.confirm('恢复此备份并重新启动 Doit？')) window.doit.backup.restore(backup.fileName) }}>
              <ArchiveRestore size={18} />
              <span><strong>{backup.kind === 'daily' ? '每日备份' : backup.kind === 'weekly' ? '每周备份' : '保护备份'}</strong><small>{new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(backup.createdAt))}</small></span>
              <RotateCcw size={16} />
            </button>
          )) : <div className="recovery-empty"><p>没有可用的自动备份</p><span>可以退出后保留当前数据文件，再手动处理。</span></div>}
        </div>
        <button className="secondary-button recovery-exit" onClick={window.doit.window.close}><Power size={16} />退出到系统托盘</button>
      </div>
    </main>
  )
}

