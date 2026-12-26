"use client";

import * as React from "react";
import {
  motion,
  AnimatePresence,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { SquareArrowOutUpRight } from "lucide-react";

function cn(...classes: Array<string | undefined | null | false>) {
  return classes.filter(Boolean).join(" ");
}

export type CardStackItem = {
  id: string | number;
  title: string;
  description?: string;
  imageSrc?: string;
  href?: string;
  ctaLabel?: string;
  tag?: string;
};

export type CardStackProps<T extends CardStackItem> = {
  items: T[];

  /** Selected index on mount */
  initialIndex?: number;

  /** How many cards are visible around the active (odd recommended) */
  maxVisible?: number;

  /** Card sizing */
  cardWidth?: number;
  cardHeight?: number;
  /** Override the stage height (defaults to the card height plus room for the fan) */
  stageHeight?: number;

  /** How much cards overlap each other (0..0.8). Higher = more overlap */
  overlap?: number;

  /** Total fan angle (deg). Higher = wider arc */
  spreadDeg?: number;

  /** 3D / depth feel */
  perspectivePx?: number;
  depthPx?: number;
  tiltXDeg?: number;

  /** Active emphasis */
  activeLiftPx?: number;
  activeScale?: number;
  inactiveScale?: number;

  /** Motion */
  springStiffness?: number;
  springDamping?: number;

  /** Behavior */
  loop?: boolean;
  autoAdvance?: boolean;
  intervalMs?: number;
  pauseOnHover?: boolean;

  /** UI */
  showDots?: boolean;
  className?: string;

  /**
   * Controlled continuous position in item index space (0..items.length-1).
   * Animated directly through motion values so scrolling never re-renders the
   * deck; React only updates when the rounded active index changes.
   */
  progress?: MotionValue<number>;

  /** Called when the user asks for a specific index (dots, drag, keyboard). */
  onSeek?: (index: number) => void;

  /** Hooks */
  onChangeIndex?: (index: number, item: T) => void;

  /** Custom renderer (optional) */
  renderCard?: (
    item: T,
    state: { active: boolean; offset: number | MotionValue<number> },
  ) => React.ReactNode;
};

function circularDistance(a: number, b: number, len: number) {
  if (len <= 1) return 0;
  const diff = Math.abs(a - b) % len;
  return Math.min(diff, len - diff);
}

function clampProgress(value: number, len: number) {
  if (len <= 1) return 0;
  return Math.min(len - 1, Math.max(0, value));
}

/**
 * Signed offset from a fractional position to item i used by the controlled
 * deck. Wraps around so the fan stays balanced on both sides of the active
 * card even when the scroll position itself is clamped to first/last project.
 */
function wrappedOffset(i: number, position: number, len: number) {
  if (len <= 1) return i - position;
  let off = (((i - position) % len) + len) % len;
  if (off > len / 2) off -= len;
  return off;
}

function wrapIndex(n: number, len: number) {
  if (len <= 0) return 0;
  return ((n % len) + len) % len;
}

/** Minimal signed offset from active index to i, with wrapping (for loop behavior). */
function signedOffset(i: number, active: number, len: number, loop: boolean) {
  const raw = i - active;
  if (!loop || len <= 1) return raw;

  // consider wrapped alternative
  const alt = raw > 0 ? raw - len : raw + len;
  return Math.abs(alt) < Math.abs(raw) ? alt : raw;
}

export function CardStack<T extends CardStackItem>({
  items,
  initialIndex = 0,
  maxVisible = 7,

  cardWidth = 520,
  cardHeight = 320,
  stageHeight,

  overlap = 0.48,
  spreadDeg = 48,

  perspectivePx = 1100,
  depthPx = 140,
  tiltXDeg = 12,

  activeLiftPx = 22,
  activeScale = 1.03,
  inactiveScale = 0.94,

  springStiffness = 280,
  springDamping = 28,

  loop = true,
  autoAdvance = false,
  intervalMs = 2800,
  pauseOnHover = true,

  showDots = true,
  className,

  progress,
  onSeek,

  onChangeIndex,
  renderCard,
}: CardStackProps<T>) {
  const reduceMotion = useReducedMotion();
  const len = items.length;
  const controlled = progress != null;

  const [active, setActive] = React.useState(() =>
    wrapIndex(initialIndex, len),
  );
  const [motionActive, setMotionActive] = React.useState(() =>
    progress ? Math.round(clampProgress(progress.get(), len)) : 0,
  );
  const [hovering, setHovering] = React.useState(false);

  // keep active in bounds if items change
  React.useEffect(() => {
    setActive((a) => wrapIndex(a, len));
  }, [len]);

  // Only notify React when the rounded active index changes; the fractional
  // motion stays in the motion value and drives transforms off the render path.
  React.useEffect(() => {
    if (!progress) return;
    const sync = (value: number) => {
      const nextIndex = Math.round(clampProgress(value, len));
      setMotionActive((previous) => (previous === nextIndex ? previous : nextIndex));
    };
    sync(progress.get());
    return progress.on("change", sync);
  }, [progress, len]);

  const onChangeRef = React.useRef(onChangeIndex);
  onChangeRef.current = onChangeIndex;
  const onSeekRef = React.useRef(onSeek);
  onSeekRef.current = onSeek;

  const current = controlled ? motionActive : active;

  React.useEffect(() => {
    if (!len) return;
    onChangeRef.current?.(current, items[current]!);
  }, [current, items, len]);

  const maxOffset = Math.max(0, Math.floor(maxVisible / 2));

  const cardSpacing = Math.max(10, Math.round(cardWidth * (1 - overlap)));
  const stepDeg = maxOffset > 0 ? spreadDeg / maxOffset : 0;

  const canGoPrev = loop || active > 0;
  const canGoNext = loop || active < len - 1;

  const seekToIndex = React.useCallback(
    (index: number) => {
      if (!len) return;
      const bounded = Math.min(len - 1, Math.max(0, index));
      if (onSeekRef.current) {
        onSeekRef.current(bounded);
        return;
      }
      setActive(wrapIndex(bounded, len));
    },
    [len],
  );

  const prev = React.useCallback(() => {
    if (!len) return;
    if (controlled || onSeekRef.current) {
      if (current <= 0) return;
      seekToIndex(current - 1);
      return;
    }
    if (!canGoPrev) return;
    setActive((a) => wrapIndex(a - 1, len));
  }, [canGoPrev, controlled, current, len, seekToIndex]);

  const next = React.useCallback(() => {
    if (!len) return;
    if (controlled || onSeekRef.current) {
      if (current >= len - 1) return;
      seekToIndex(current + 1);
      return;
    }
    if (!canGoNext) return;
    setActive((a) => wrapIndex(a + 1, len));
  }, [canGoNext, controlled, current, len, seekToIndex]);

  // keyboard navigation (when container focused)
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") prev();
    if (e.key === "ArrowRight") next();
  };

  // autoplay
  React.useEffect(() => {
    if (!autoAdvance || controlled) return;
    if (reduceMotion) return;
    if (!len) return;
    if (pauseOnHover && hovering) return;

    const id = window.setInterval(
      () => {
        if (loop || active < len - 1) next();
      },
      Math.max(700, intervalMs),
    );

    return () => window.clearInterval(id);
  }, [
    autoAdvance,
    controlled,
    intervalMs,
    hovering,
    pauseOnHover,
    reduceMotion,
    len,
    loop,
    active,
    next,
  ]);

  if (!len) return null;

  const activeItem = items[current]!;

  return (
    <div
      className={cn("w-full", className)}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      {/* Stage */}
      <div
        className="relative w-full outline-none focus-visible:ring-2 focus-visible:ring-base-content/20 rounded-3xl"
        style={{ height: stageHeight ?? Math.max(380, cardHeight + 80) }}
        tabIndex={0}
        role="group"
        aria-roledescription="carousel"
        aria-label="Project cards"
        onKeyDown={onKeyDown}
      >
        {/* background wash / spotlight (unique feel) */}
        <div
          className="pointer-events-none absolute inset-x-0 top-6 mx-auto h-48 w-[70%] rounded-full bg-black/5 blur-3xl dark:bg-white/5"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto h-40 w-[76%] rounded-full bg-black/10 blur-3xl dark:bg-black/30"
          aria-hidden="true"
        />

        <div
          className="absolute inset-0 flex items-end justify-center"
          style={{
            perspective: `${perspectivePx}px`,
          }}
        >
          {controlled && progress ? (
            items.map((item, i) => {
              const distance = circularDistance(i, current, len);
              if (distance > maxOffset) return null;
              const isActive = i === current;
              const dragProps = isActive
                ? {
                    drag: "x" as const,
                    dragConstraints: { left: 0, right: 0 },
                    dragElastic: 0.18,
                    onDragEnd: (
                      _e: unknown,
                      info: { offset: { x: number }; velocity: { x: number } },
                    ) => {
                      if (reduceMotion) return;
                      const travel = info.offset.x;
                      const v = info.velocity.x;
                      const threshold = Math.min(160, cardWidth * 0.22);
                      if (travel > threshold || v > 650) prev();
                      else if (travel < -threshold || v < -650) next();
                    },
                  }
                : {};

              return (
                <ControlledFanCard
                  key={item.id}
                  item={item}
                  index={i}
                  len={len}
                  position={progress}
                  maxOffset={maxOffset}
                  cardWidth={cardWidth}
                  cardHeight={cardHeight}
                  cardSpacing={cardSpacing}
                  stepDeg={stepDeg}
                  depthPx={depthPx}
                  tiltXDeg={tiltXDeg}
                  activeLiftPx={activeLiftPx}
                  activeScale={activeScale}
                  inactiveScale={inactiveScale}
                  zIndex={isActive ? 1000 : 100 - distance}
                  isActive={isActive}
                  dragProps={dragProps}
                  onSelect={() => seekToIndex(i)}
                  renderCard={renderCard}
                />
              );
            })
          ) : (
            <AnimatePresence initial={false}>
              {items.map((item, i) => {
                const off = signedOffset(i, active, len, loop);
                const abs = Math.abs(off);
                const visible = abs <= maxOffset;

                // hide far-away cards cleanly
                if (!visible) return null;

                // fan geometry
                const rotateZ = off * stepDeg;
                const x = off * cardSpacing;
                const y = abs * 10; // subtle arc-down feel
                const z = -abs * depthPx;

                const isActive = i === current;
                // 1 at the centered card, 0 once a card is a full step away.
                const focus = Math.max(0, 1 - Math.min(1, abs));

                const scale = inactiveScale + (activeScale - inactiveScale) * focus;
                const lift = -activeLiftPx * focus;

                const rotateX = tiltXDeg * (1 - focus);

                // Keep the active card above the rest of the fan even mid-step,
                // when the card it is transitioning from may be slightly closer.
                const zIndex = isActive ? 1000 : 100 - abs;

                // drag only on the active card
                const dragProps = isActive
                  ? {
                      drag: "x" as const,
                      dragConstraints: { left: 0, right: 0 },
                      dragElastic: 0.18,
                      onDragEnd: (
                        _e: unknown,
                        info: { offset: { x: number }; velocity: { x: number } },
                      ) => {
                        if (reduceMotion) return;
                        const travel = info.offset.x;
                        const v = info.velocity.x;
                        const threshold = Math.min(160, cardWidth * 0.22);

                        // swipe logic
                        if (travel > threshold || v > 650) prev();
                        else if (travel < -threshold || v < -650) next();
                      },
                    }
                  : {};

                return (
                  <motion.div
                    key={item.id}
                    className={cn(
                      "absolute bottom-0 rounded-2xl border-4 border-black/10 dark:border-white/10 overflow-hidden shadow-xl",
                      "will-change-transform select-none",
                      isActive
                        ? "cursor-grab active:cursor-grabbing"
                        : "cursor-pointer",
                    )}
                    style={{
                      width: cardWidth,
                      height: cardHeight,
                      zIndex,
                    }}
                    initial={
                      reduceMotion
                        ? false
                        : {
                            opacity: 0,
                            y: y + 40,
                            x,
                            z,
                            rotateZ,
                            rotateX,
                            scale,
                          }
                    }
                    animate={{
                      opacity: 1,
                      x,
                      y: y + lift,
                      z,
                      rotateZ,
                      rotateX,
                      scale,
                    }}
                    transition={{
                      type: "spring",
                      stiffness: springStiffness,
                      damping: springDamping,
                    }}
                    onClick={() => seekToIndex(i)}
                    {...dragProps}
                  >
                    {renderCard ? (
                      renderCard(item, { active: isActive, offset: off })
                    ) : (
                      <DefaultFanCard item={item} active={isActive} />
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* Dots navigation centered at bottom */}
      {showDots ? (
        <div className="mt-6 flex items-center justify-center gap-3">
          <div className="flex items-center gap-2">
            {items.map((it, idx) => {
              const on = idx === current;
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => seekToIndex(idx)}
                  className={cn(
                    "h-2 w-2 cursor-pointer rounded-full transition",
                    on
                      ? "bg-base-content"
                      : "bg-base-content/30 hover:bg-base-content/50",
                  )}
                  aria-label={`Go to ${it.title}`}
                  aria-current={on ? "true" : undefined}
                />
              );
            })}
          </div>
          {activeItem.href ? (
            <a
              href={activeItem.href}
              target="_blank"
              rel="noreferrer"
              className="text-muted hover:text-base-content transition"
              aria-label={`Open ${activeItem.title}`}
            >
              <SquareArrowOutUpRight className="h-4 w-4" />
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

type FanDragProps = {
  drag?: "x";
  dragConstraints?: { left: number; right: number };
  dragElastic?: number;
  onDragEnd?: (
    event: unknown,
    info: { offset: { x: number }; velocity: { x: number } },
  ) => void;
};

/**
 * Scroll-driven fan card. Every transform is derived from the shared position
 * motion value, so scrolling updates styles directly without React renders or
 * spring lag.
 */
function ControlledFanCard<T extends CardStackItem>({
  item,
  index,
  len,
  position,
  maxOffset,
  cardWidth,
  cardHeight,
  cardSpacing,
  stepDeg,
  depthPx,
  tiltXDeg,
  activeLiftPx,
  activeScale,
  inactiveScale,
  zIndex,
  isActive,
  dragProps,
  onSelect,
  renderCard,
}: {
  item: T;
  index: number;
  len: number;
  position: MotionValue<number>;
  maxOffset: number;
  cardWidth: number;
  cardHeight: number;
  cardSpacing: number;
  stepDeg: number;
  depthPx: number;
  tiltXDeg: number;
  activeLiftPx: number;
  activeScale: number;
  inactiveScale: number;
  zIndex: number;
  isActive: boolean;
  dragProps: FanDragProps;
  onSelect: () => void;
  renderCard?: (
    item: T,
    state: { active: boolean; offset: number | MotionValue<number> },
  ) => React.ReactNode;
}) {
  const off = useTransform(position, (value) => wrappedOffset(index, value, len));
  const abs = useTransform(off, (value) => Math.abs(value));
  const x = useTransform(off, (value) => value * cardSpacing);
  const rotateZ = useTransform(off, (value) => value * stepDeg);
  const z = useTransform(abs, (value) => -value * depthPx);
  const focus = useTransform(abs, (value) => Math.max(0, 1 - Math.min(1, value)));
  const yBase = useTransform(abs, (value) => value * 10);
  const lift = useTransform(focus, (value) => -activeLiftPx * value);
  const y = useTransform(() => yBase.get() + lift.get());
  const scale = useTransform(
    focus,
    (value) => inactiveScale + (activeScale - inactiveScale) * value,
  );
  const rotateX = useTransform(focus, (value) => tiltXDeg * (1 - value));
  // Fade the last half-step at the edge of the mounted window.
  const opacity = useTransform(abs, (value) =>
    Math.max(0, Math.min(1, (maxOffset + 0.5 - value) / 0.5)),
  );

  return (
    <motion.div
      className={cn(
        "absolute bottom-0 rounded-2xl border-4 border-black/10 dark:border-white/10 overflow-hidden shadow-xl",
        "will-change-transform select-none",
        isActive ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
      )}
      style={{
        width: cardWidth,
        height: cardHeight,
        zIndex,
        x,
        y,
        z,
        rotateZ,
        rotateX,
        scale,
        opacity,
      }}
      onClick={onSelect}
      {...dragProps}
    >
      {renderCard ? (
        renderCard(item, { active: isActive, offset: off })
      ) : (
        <DefaultFanCard item={item} active={isActive} />
      )}
    </motion.div>
  );
}

function DefaultFanCard({ item }: { item: CardStackItem; active: boolean }) {
  return (
    <div className="relative h-full w-full">
      {/* image */}
      <div className="absolute inset-0">
        {item.imageSrc ? (
          <img
            src={item.imageSrc}
            alt={item.title}
            className="h-full w-full object-cover"
            draggable={false}
            loading="eager"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-base-200 text-sm text-muted">
            No image
          </div>
        )}
      </div>

      {/* subtle gradient overlay at bottom for text readability */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

      {/* content */}
      <div className="relative z-10 flex h-full flex-col justify-end p-5">
        <div className="truncate text-lg font-semibold text-white">
          {item.title}
        </div>
        {item.description ? (
          <div className="mt-1 line-clamp-2 text-sm text-white/80">
            {item.description}
          </div>
        ) : null}
      </div>
    </div>
  );
}
