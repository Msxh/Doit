import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArchiveRestore, Power, RotateCcw } from 'lucide-react'
import { unwrap } from '../api'
import { useConfirmDialog } from './ConfirmDialog'

export default function RecoveryScreen() {
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmDialog()
  const [restoring, setRestoring] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const backups = useQuery({ queryKey: ['recovery-backups'], queryFn: async () => unwrap(await window.doit.backup.list()) })
  const restore = async (fileName: string) => {
    if (!await confirmAction({ title: '恢复备份', message: '恢复会替换当前本地数据并重新启动 Doit。是否继续？', confirmLabel: '恢复并重启', tone: 'danger' })) return
    setRestoring(fileName)
    setError(null)
    try { unwrap(await window.doit.backup.restore(fileName)) }
    catch (reason) {
      setRestoring(null)
      setError(reason instanceof Error ? reason.message : '恢复失败，请保留数据目录并重试')
    }
  }
  return <>
    <main className="recovery-screen">
      <div className="recovery-card">
        <span className="recovery-icon"><AlertTriangle size={30} /></span>
        <p className="eyebrow">安全恢复模式</p>
        <h1>本地数据库需要恢复</h1>
        <p className="recovery-copy">Doit 检测到数据库升级失败或完整性异常，因此没有继续写入。请选择一个最近的保护/自动备份恢复，现有文件不会被静默修改。</p>
        <div className="recovery-list">
          {backups.isLoading ? <div className="search-loading"><span className="spinner" />正在读取备份</div> : backups.isError ? <div className="recovery-empty" role="alert"><p>读取备份失败</p><span>数据目录仍保持只读，请重试。</span><button type="button" onClick={() => void backups.refetch()}>重新读取</button></div> : backups.data?.length ? backups.data.map((backup) => (
            <button key={backup.fileName} disabled={Boolean(restoring)} onClick={() => void restore(backup.fileName)}>
              <ArchiveRestore size={18} />
              <span><strong>{backup.kind === 'daily' ? '每日备份' : backup.kind === 'weekly' ? '每周备份' : '保护备份'}</strong><small>{new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(backup.createdAt))}</small></span>
              {restoring === backup.fileName ? <span className="spinner" aria-label="正在恢复" /> : <RotateCcw size={16} />}
            </button>
          )) : <div className="recovery-empty"><p>没有可用的自动备份</p><span>可以退出后保留当前数据文件，再手动处理。</span></div>}
        </div>
        {error && <p className="recovery-error" role="alert">{error}</p>}
        <button className="secondary-button recovery-exit" onClick={window.doit.window.close}><Power size={16} />退出到系统托盘</button>
      </div>
    </main>
    {confirmDialog}
  </>
}
