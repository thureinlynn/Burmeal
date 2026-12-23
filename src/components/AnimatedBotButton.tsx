import React, { useState } from 'react';
import { HelpCircle, Sparkles } from 'lucide-react';

interface AnimatedBotButtonProps {
  variant: 'shop' | 'help';
  label: string;
  ariaLabel: string;
  testId: string;
  onClick: () => void;
  className?: string;
}

const BOT_IMAGE_SRC = '/assets/aistudio/Gemini_Generated_Image_64bd73a263bd4941_21beaae4.png';

/**
 * Live animated mascot trigger built on top of the attached BurMeal Pyatthat Bot PNG.
 * Features gentle hovering motion, pulsing antenna orb, hand sparkle, and a live
 * blinking/glancing/smiling SVG visor overlay aligned to the bot's dark screen.
 */
export const AnimatedBotButton: React.FC<AnimatedBotButtonProps> = ({
  variant,
  label,
  ariaLabel,
  testId,
  onClick,
  className = '',
}) => {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={ariaLabel}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsHovered(true)}
      onBlur={() => setIsHovered(false)}
      className={`group fixed bottom-24 md:bottom-6 right-4 md:right-6 z-40 flex flex-col items-center gap-0.5 focus:outline-none cursor-pointer select-none ${className}`}
    >
      {/* Floating Mascot Body */}
      <div
        className={`relative w-[78px] h-[78px] md:w-[88px] md:h-[88px] transition-transform duration-200 ${
          isHovered ? 'scale-110 -translate-y-1' : 'scale-100'
        }`}
      >
        {/* Ground cyan glow shadow */}
        <span
          aria-hidden="true"
          className="bot-shadow-pulse pointer-events-none absolute bottom-1 left-1/2 w-10 h-2 rounded-full bg-cyan-400/50 blur-[3px]"
        />

        {/* Animated hover wrapper */}
        <div className="bot-float relative w-full h-full drop-shadow-[0_6px_12px_rgba(122,26,33,0.22)]">
          {/* Actual attached mascot image */}
          <img
            src={BOT_IMAGE_SRC}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="w-full h-full object-contain pointer-events-none"
          />

          {/* Live pulsing antenna orb halo */}
          <span
            aria-hidden="true"
            className="bot-antenna-pulse pointer-events-none absolute w-3.5 h-3.5 rounded-full bg-cyan-300/70 blur-[2px]"
            style={{ left: '49.98%', top: '10.2%' }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_2px_rgba(34,211,238,0.95)]"
            style={{ left: '49.98%', top: '10.2%', transform: 'translate(-50%, -50%)' }}
          />

          {/* Live twinkling sparkle near raised hand */}
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="bot-sparkle-twinkle pointer-events-none absolute w-3.5 h-3.5 text-cyan-300 drop-shadow-[0_0_4px_rgba(34,211,238,0.9)]"
            style={{ left: '72%', top: '57%' }}
          >
            <path
              fill="currentColor"
              d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z"
            />
          </svg>

          {/* Live animated face visor overlay aligned to the bot's dark glass screen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute overflow-hidden"
            style={{
              left: '34.2%',
              top: '51.4%',
              width: '28.6%',
              height: '11.4%',
              borderRadius: '34% / 44%',
              background:
                'linear-gradient(180deg, #1b2d3c 0%, #111f2b 58%, #0d1722 100%)',
              boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.22), inset 0 -1px 2px rgba(0,0,0,0.45)',
            }}
          >
            {/* Subtle glossy visor reflection */}
            <div
              className="absolute top-0 left-1 right-1 h-[38%] rounded-full opacity-25"
              style={{
                background: 'linear-gradient(180deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0) 100%)',
              }}
            />

            <svg
              viewBox="0 0 64 26"
              className="bot-face-glance relative w-full h-full"
              style={{ overflow: 'visible' }}
            >
              {/* Rosy blush cheeks */}
              <g opacity={isHovered ? 0.98 : 0.85}>
                <line x1="9" y1="18" x2="11.5" y2="15" stroke="#ff7c8a" strokeWidth="1.6" strokeLinecap="round" />
                <line x1="12.5" y1="18" x2="15" y2="15" stroke="#ff7c8a" strokeWidth="1.6" strokeLinecap="round" />
                <line x1="49" y1="18" x2="51.5" y2="15" stroke="#ff7c8a" strokeWidth="1.6" strokeLinecap="round" />
                <line x1="52.5" y1="18" x2="55" y2="15" stroke="#ff7c8a" strokeWidth="1.6" strokeLinecap="round" />
              </g>

              {isHovered ? (
                <>
                  {/* Hover: cheerful winking eye + bright sparkly eye */}
                  <g className="drop-shadow-[0_0_2.5px_rgba(103,232,249,0.95)]">
                    <path
                      d="M16 12.5 C17.8 7.5, 24.2 7.5, 26 12.5"
                      fill="none"
                      stroke="#7ff0ff"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M38 11.5 L47.5 11.5"
                      fill="none"
                      stroke="#7ff0ff"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <path
                      d="M27.5 16.2 C29.6 19.6, 34.4 19.6, 36.5 16.2"
                      fill="none"
                      stroke="#7ff0ff"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </g>
                </>
              ) : (
                <>
                  {/* Idle: live blinking glowing cyan arc eyes & warm smile */}
                  <g className="drop-shadow-[0_0_2px_rgba(56,217,245,0.85)]">
                    <g className="bot-eye-blink">
                      <path
                        d="M16.5 12.8 C18.2 7.8, 24.3 7.8, 26 12.8"
                        fill="none"
                        stroke="#5eeeff"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                    </g>
                    <g className="bot-eye-blink" style={{ animationDelay: '0.04s' }}>
                      <path
                        d="M38 12.8 C39.7 7.8, 45.8 7.8, 47.5 12.8"
                        fill="none"
                        stroke="#5eeeff"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                    </g>
                    <path
                      d="M28.2 16.3 C30 18.8, 34 18.8, 35.8 16.3"
                      fill="none"
                      stroke="#5eeeff"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                    />
                  </g>
                </>
              )}
            </svg>
          </div>
        </div>
      </div>

      {/* Crisp Badge Pill (clearly distinguishes Shop Management AI vs Public BurMeal Help) */}
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shadow-md transition-all ${
          variant === 'shop'
            ? 'bg-[#7A1A21] group-hover:bg-[#5F1319] text-white border border-white/20'
            : 'bg-white dark:bg-stone-900 text-[#7A1A21] dark:text-rose-200 border border-[#7A1A21]/30 dark:border-rose-700/60 group-hover:bg-[#7A1A21] group-hover:text-white'
        }`}
      >
        {variant === 'shop' ? (
          <Sparkles className="w-3 h-3 shrink-0" />
        ) : (
          <HelpCircle className="w-3 h-3 shrink-0" />
        )}
        <span>{label}</span>
      </span>
    </button>
  );
};
