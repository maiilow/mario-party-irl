// The player's icon on every screen: the guest's photo with a ring in their
// character's colour and, from BADGE_MIN px up, the character's picture as a
// badge in the corner. Without a guest photo (the join grid, plain character
// badges) it is the character's picture on a pale circle, or, without one, a
// circle in the colour with the character's first letter.
import { characterImage, guestPhoto } from '@/lib/game.config';

/** Smaller avatars (log lines, chips) get no character badge: it would be a smudge. */
const BADGE_MIN = 40;

// Dark letters on light character colours (Toad, Kirby, Koopa…), white on the rest.
export function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 170 ? '#1b2745' : '#ffffff';
}

type Props = {
  /** Guest name (for the photo); omit for a plain character badge. */
  realName?: string;
  /** Character name: its first letter is the fallback. */
  character: string;
  color: string;
  size: number;
  /** Extra shadow, e.g. the gold glow of a winner. */
  glow?: string;
  /** Width of the coloured frame around a photo, in px (default 2). */
  ring?: number;
  className?: string;
};

export function Avatar({ realName, character, color, size, glow, ring: ringPx, className = '' }: Props) {
  const photo = realName ? guestPhoto(realName) : null;
  const charImg = characterImage(character);
  const ring = ringPx ?? 2;
  const pale = color.toUpperCase() === '#FAFAFA' || color.toUpperCase() === '#E8E8E8';
  if (photo) {
    const badge = charImg && size >= BADGE_MIN ? Math.round(size * 0.42) : 0;
    return (
      <div className={`relative shrink-0 ${className}`} style={{ width: size, height: size }}>
        <div className="cc-avatar overflow-hidden"
          style={{
            width: size, height: size, background: color,
            boxShadow: [`inset 0 0 0 ${ring}px ${color}`, pale ? `0 0 0 1px rgba(27,39,69,0.25)` : '', glow ?? ''].filter(Boolean).join(', '),
          }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt={realName} draggable={false}
            style={{ width: size - ring * 2, height: size - ring * 2, borderRadius: 9999, objectFit: 'cover', display: 'block' }} />
        </div>
        {badge > 0 && (
          <div className="cc-avatar absolute overflow-hidden"
            style={{
              width: badge, height: badge, right: -Math.round(size * 0.06), bottom: -Math.round(size * 0.06),
              background: '#fbf1dc', boxShadow: `inset 0 0 0 ${Math.max(1.5, badge * 0.07)}px ${pale ? '#c9c3b6' : color}, 0 1px 3px rgba(0,0,0,0.35)`,
            }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={charImg!} alt={character} draggable={false}
              style={{ width: badge * 0.78, height: badge * 0.78, objectFit: 'contain', display: 'block' }} />
          </div>
        )}
      </div>
    );
  }
  if (charImg) {
    return (
      <div className={`cc-avatar shrink-0 overflow-hidden ${className}`}
        style={{
          width: size, height: size, background: '#fbf1dc',
          boxShadow: [`inset 0 0 0 ${Math.max(2, size * 0.06)}px ${pale ? '#c9c3b6' : color}`, glow ?? ''].filter(Boolean).join(', '),
        }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={charImg} alt={character} draggable={false}
          style={{ width: size * 0.78, height: size * 0.78, objectFit: 'contain', display: 'block' }} />
      </div>
    );
  }
  return (
    <div className={`cc-avatar font-black shrink-0 ${className}`}
      style={{
        width: size, height: size, fontSize: size * 0.42, background: color, color: textOn(color),
        boxShadow: [pale ? 'inset 0 0 0 2px rgba(27,39,69,0.15)' : '', glow ?? ''].filter(Boolean).join(', ') || undefined,
      }}>
      {character[0]?.toUpperCase()}
    </div>
  );
}

/** Shorthand for a player from the game state. */
export function PlayerAvatar({ player, size, glow, ring, className }: {
  player: { realName: string; character: string; color: string }; size: number; glow?: string; ring?: number; className?: string;
}) {
  return <Avatar realName={player.realName} character={player.character} color={player.color} size={size} glow={glow} ring={ring} className={className} />;
}
