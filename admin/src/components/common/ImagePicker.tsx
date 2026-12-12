import { MediaLibrary } from '../../features/media/components/MediaLibrary'
import type { MediaAsset } from '../../types/catalog'
import { Overlay } from './Overlay'
import { Button } from './ui'

interface ImagePickerProps {
  open: boolean
  onClose: () => void
  /** Called with the chosen library asset; the picker closes itself afterwards. */
  onSelect: (asset: MediaAsset) => void
  title?: string
}

/** Opens the media library in a dialog: upload a new image or choose an existing one. */
export function ImagePicker({ open, onClose, onSelect, title = 'Choose an image' }: ImagePickerProps) {
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={title}
      description="Upload a new image or pick one from the library."
      size="xl"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      }
    >
      <MediaLibrary
        mode="select"
        pageSize={12}
        onSelect={(asset) => {
          onSelect(asset)
          onClose()
        }}
      />
    </Overlay>
  )
}
