import { useState } from 'react'

const defaultProfileAvatarUrl = new URL('../assets/default-profile-avatar.png', import.meta.url).href

interface Props {
  assetId?: string | null
  className?: string
}

export default function ProfileAvatar({ assetId, className }: Props) {
  const [failedAssetId, setFailedAssetId] = useState<string | null>(null)
  if (assetId && failedAssetId !== assetId) {
    return <img className={className} data-profile-avatar="custom" src={`doit-asset://asset/${assetId}`} alt="" aria-hidden="true" onError={() => setFailedAssetId(assetId)} />
  }
  return <img className={className} data-profile-avatar="default" data-ticktick-glyph="account-avatar" src={defaultProfileAvatarUrl} alt="" aria-hidden="true" />
}
