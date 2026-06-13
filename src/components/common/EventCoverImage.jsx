import { cn } from '@/lib/utils';
import { getEventCoverImageStyle } from '@/constants/eventImagePositions';

/**
 * Event cover image with admin-configurable focal point, pan, and zoom.
 * The image is sized to cover the frame (with overflow), then panned/zoomed
 * before the container clips — so pan reveals uncropped regions of the source.
 *
 * @param {{
 *   src: string,
 *   framing?: { imagePosition?: string, imageScale?: number, imageTranslateX?: number, imageTranslateY?: number },
 *   className?: string,
 *   loading?: 'lazy' | 'eager',
 * }} props
 */
export default function EventCoverImage({ src, framing, className, loading = 'lazy' }) {
  return (
    <div className={cn('relative h-full w-full overflow-hidden', className)}>
      <img
        src={src}
        alt=""
        loading={loading}
        className="absolute max-w-none"
        style={getEventCoverImageStyle(framing)}
      />
    </div>
  );
}
