import { useState } from 'react'

interface Props {
  assetId?: string | null
  className?: string
}

export default function ProfileAvatar({ assetId, className }: Props) {
  const [failedAssetId, setFailedAssetId] = useState<string | null>(null)
  if (assetId && failedAssetId !== assetId) {
    return <img className={className} data-profile-avatar="custom" src={`doit-asset://asset/${assetId}`} alt="" aria-hidden="true" onError={() => setFailedAssetId(assetId)} />
  }
  return <DefaultProfileGlyph className={className} />
}

function DefaultProfileGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} data-profile-avatar="default" data-ticktick-glyph="account-avatar" viewBox="0 0 34 34" aria-hidden="true">
      <rect width="34" height="34" rx="8" fill="#d85f73" />
      <path d="M0 24c4.6-2.8 9-3.3 13.2-1.7 4.4 1.7 8.1 1.4 11.2-.9 3.1-2.3 6.3-2.5 9.6-.6V34H0Z" fill="#6d3d55" />
      <path d="M7.1 15.5c0-5.2 3.2-9 8.3-9 5.2 0 8.1 3.5 8.1 8.8 0 2.5-.9 4.5-2.1 5.8H9.1c-1.3-1.5-2-3.4-2-5.6Z" fill="#592f45" />
      <circle cx="15.3" cy="15.2" r="5.4" fill="#ffd7c6" />
      <path d="M9.9 15c.3-4.7 2.3-7.3 5.6-7.3 3.7 0 5.5 2.7 5.5 7.1-2.1-1.8-4.5-2.6-7-2.5-1.5.1-2.9 1-4.1 2.7Z" fill="#48283d" />
      <path d="M12.1 21.2c1.2 1 5.3 1 6.6 0l3.5 5.2H8.7Z" fill="#f1b7a6" />
      <path d="M7.2 31c.9-4.2 3.7-6.6 8.1-6.6 4.5 0 7.5 2.4 8.3 6.6Z" fill="#8ca4d6" />
    </svg>
  )
}
