// Reactions: the bar you send them from, and what everyone sees (docs/design/reactions.md).

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { type Offer, REACTIONS, type Reaction } from "../game/reactions";
import type { Avatar as AvatarName, View } from "../game/view";
import type { Reacted } from "../server/messages";
import { Avatar, type Mood } from "./Avatar";
import { savedReactions } from "./browser";
import type { Send } from "./connection";
import { CloseIcon } from "./Domino";
import { ReactionIcon, reactionLabel } from "./ReactionIcon";
import { playEffect } from "./sound";

const second = 1_000;
/** How long a face stays changed, and how long people have to join a storm. */
const SHOWN = 4 * second;
/** A tap this soon after the buttons change was meant for the ones before. */
const JUST_CHANGED = second / 3;
/** The most that can cross the screen at once. */
const MOST = 60;

const moods: Record<Reaction, Mood> = {
  joy: "happy",
  laughter: "happy",
  applause: "happy",
  sneaky: "happy",
  sadness: "sad",
  sympathy: "sad",
  shock: "shocked",
  hurry: "shocked",
};

// What everyone sees

/** A reaction that crosses the screen in a storm. */
interface Drop {
  left: number;
  size: number;
  wait: number;
  turn: number;
}

interface Seen extends Reacted {
  id: number;
  /** Where it flies up from: that player's avatar. */
  from: { x: number; y: number };
  storm: Drop[];
}

const Latest = createContext<Seen[]>([]);
export const ReactionsProvider = Latest.Provider;

/** The last few seconds of reactions, and how to add one. */
export function useReactions() {
  const [seen, setSeen] = useState<Seen[]>([]);
  const nextId = useRef(0);

  function add({ seat, reaction }: Reacted) {
    playEffect(reaction);
    const id = nextId.current++;
    const box = document.querySelector(`[data-avatar="${seat}"]`)?.getBoundingClientRect();
    const from = box
      ? { x: box.left + box.width / 2, y: box.top + box.height / 2 }
      : { x: innerWidth / 2, y: innerHeight * 0.8 };
    setSeen((seen) => [...seen, { id, seat, reaction, from, storm: stormFor(seen, seat) }]);
    setTimeout(() => setSeen((seen) => seen.filter((each) => each.id !== id)), SHOWN);
  }
  return [seen, add] as const;
}

/** What this person's reaction adds to the storm, if there is one. More people make it bigger. */
export function stormFor(seen: Pick<Seen, "seat" | "storm">[], seat: number): Drop[] {
  const people = new Set([...seen.map((each) => each.seat), seat]).size;
  if (people < 2 || seen.length < 2) return [];
  const flying = seen.reduce((sum, { storm }) => sum + storm.length, 0);
  return Array.from({ length: Math.min(people * 3, MOST - flying) }, () => ({
    left: Math.random() * 100,
    size: 30 + Math.random() * 40,
    wait: Math.random() * 0.8,
    turn: Math.random() * 120 - 60,
  }));
}

/** Everything that's flying. It covers the screen, and never catches a tap. */
export function Flights() {
  return (
    <div className="flights" aria-hidden="true">
      {useContext(Latest).map(({ id, reaction, from, storm }) => (
        <div key={id}>
          <span className="flight" style={{ left: from.x, top: from.y }}>
            <ReactionIcon name={reaction} size={54} />
          </span>
          {storm.map(({ left, size, wait, turn }, i) => (
            <span
              key={i}
              className="storm"
              style={{
                left: `${left}%`,
                animationDelay: `${wait}s`,
                ["--turn" as string]: `${turn}deg`,
              }}
            >
              <ReactionIcon name={reaction} size={size} />
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

interface FaceProps {
  avatar: AvatarName;
  size: number;
  /** Whose face it is, if they can react. */
  seat?: number;
}

/** Someone's avatar. It jumps and changes its face when they react. */
export function Face({ avatar, size, seat }: FaceProps) {
  const latest = useContext(Latest).findLast((each) => each.seat === seat);
  return (
    <span
      key={latest?.id}
      className={latest ? "face jumping" : "face"}
      data-avatar={seat}
      style={{ width: size, height: size }}
    >
      <Avatar name={avatar} mood={latest ? moods[latest.reaction] : "happy"} size={size} />
    </span>
  );
}

// What you send

interface ReactionBarProps {
  view: View;
  /** What the game is offering now, and how to close it. */
  offer: Offer | null;
  onClose: () => void;
  send: Send;
}

/** All eight reactions, one tap each, or the few that fit something that just happened. */
function ReactionBar({ view, offer, onClose, send }: ReactionBarProps) {
  const changed = useRef(-Infinity);
  const last = useRef(offer);
  useEffect(() => {
    // When the bar has only just opened, there was nothing here to tap before.
    if (last.current !== offer) changed.current = Date.now();
    last.current = offer;
  }, [offer]);

  const button = (reaction: Reaction) => (
    <button
      key={reaction}
      type="button"
      aria-label={reactionLabel[reaction]}
      title={reactionLabel[reaction]}
      onClick={() => {
        if (Date.now() - changed.current < JUST_CHANGED) return;
        send({ type: "react", reaction });
        onClose();
      }}
    >
      <ReactionIcon name={reaction} size={34} />
    </button>
  );

  if (!offer) {
    return (
      <div className="reactions" role="group" aria-label="React">
        {REACTIONS.map(button)}
      </div>
    );
  }
  const [title, detail] = offerText(offer, view);
  return (
    <div className="reactions offer" role="group" aria-label="React">
      <p role="status">
        <strong>{title}</strong>
        <span>{detail}</span>
      </p>
      {offer.reactions.map(button)}
      <button type="button" className="close" aria-label="Don’t react" onClick={onClose}>
        <CloseIcon size={18} />
      </button>
    </div>
  );
}

interface SmileyProps {
  open: boolean;
  /** What happened that you may want to react to, if you can't see the offer. */
  news: string | null;
  onClick: () => void;
}

/** Opens and closes the reactions. When there's something to react to, it turns yellow and wiggles. */
const Smiley = ({ open, news, onClick }: SmileyProps) => (
  <button
    type="button"
    className={`smiley ${news ? "news" : ""}`}
    aria-expanded={open}
    aria-label={news ? `${news} React` : "Reactions"}
    onClick={onClick}
  >
    <svg className="icon" width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
      <circle cx="15" cy="15" r="11.5" />
      <path d="M11 12v.6M19 12v.6M9.5 17.5q5.5 6 11 0" />
    </svg>
  </button>
);

/**
 * The bar, whether to show it at the table, and the smiley that opens and closes it. Nothing here
 * depends on time: an offer stays until you react, close it, or there's a newer one. Call it
 * somewhere that stays open for the whole round, because an offer from before then is old news.
 */
export function useReactionBar(view: View, send: Send) {
  const [offer, closeOffer] = useOffer(view);
  const [open, setOpen] = useState(savedReactions.get);
  /** The bar was closed, and you tapped the smiley to see an offer. It closes again after that. */
  const [peeking, setPeeking] = useState(false);
  const peekedAt = useRef(-Infinity);
  if (peeking && !offer) setPeeking(false);
  const showing = open || peeking;

  function toggle() {
    if (offer && !open) {
      // The second half of a double tap doesn't throw the offer away.
      if (Date.now() - peekedAt.current < JUST_CHANGED) return;
      if (peeking) return closeOffer();
      peekedAt.current = Date.now();
      return setPeeking(true);
    }
    closeOffer();
    savedReactions.set(!open);
    setOpen(!open);
  }
  return {
    bar: <ReactionBar {...{ view, offer, send }} onClose={closeOffer} />,
    showing,
    smiley: (
      <Smiley
        open={showing}
        news={offer && !showing ? offerText(offer, view).join(" ") : null}
        onClick={toggle}
      />
    ),
  };
}

/** The latest offer, and how to close it. */
function useOffer(view: View) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const seen = useRef(view.offer?.event);
  useEffect(() => {
    // There's nothing to react to anymore.
    const since = view.events.slice(offer?.event ?? Infinity);
    if (since.some(({ type }) => type === "tookBack")) setOffer(null);
    if (!view.offer || view.offer.event === seen.current) return;
    seen.current = view.offer.event;
    setOffer(view.offer);
  }, [view]);
  return [offer, () => setOffer(null)] as const;
}

/** What happened: a line that always fits, and a few more words. */
function offerText({ about, seat }: Offer, view: View): [title: string, detail: string] {
  const who = seat === view.seat ? "You" : view.players[seat].name;
  switch (about) {
    case "opened":
      return ["Your line’s open!", "Only you see this"];
    case "blocked":
      return ["You’re blocked!", "Only you see this"];
    case "twoAtOnce":
      return [who, "went out with two at once!"];
    case "gotAway":
      return [who, "didn’t say “Walking”!"];
    case "out":
      return [who, "went out!"];
    case "shed":
      return [who, "dumped a lot of points!"];
    case "caught":
      return [who, "got caught!"];
  }
}
