import { Link } from 'react-router'
import type { GroupStory } from '../../api/types'
import { storyParagraphs } from './rules'

/**
 * The group's story in the student's course header (FR-09): its name and the opening paragraph
 * in two lines; the whole story is at the top of Zasady.
 */
export function StoryTeaser({ story, rulesHref }: { story: GroupStory; rulesHref: string }) {
  const opening = storyParagraphs(story.description)[0] ?? ''
  return (
    <section
      aria-label="Fabuła grupy"
      className="mt-3 max-w-[96ch] border-l-2 border-blask-peri pl-3 text-[0.9375rem]"
    >
      <p className="leading-snug">
        <span className="text-xs font-semibold tracking-wide text-blask-iris uppercase">
          Fabuła
        </span>{' '}
        <span className="font-semibold text-blask-ink">{story.name}</span>
      </p>
      {opening !== '' && (
        <p className="mt-0.5 line-clamp-2 leading-relaxed text-blask-graphite">{opening}</p>
      )}
      <Link
        to={rulesHref}
        className="mt-1 inline-block text-sm font-semibold text-blask-ink underline decoration-blask-peri underline-offset-4 hover:decoration-blask-cobalt"
      >
        Cała fabuła i zasady
      </Link>
    </section>
  )
}
