import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router'
import { isNotAvailable } from '../../../api/client'
import { useScrollTo } from '../../../lib/lenis'
import { ChevronSideIcon, IndexIcon } from '../courseIcons'
import { rangeLabel } from '../courseDates'
import { findActivity, type CourseOutlet } from '../courseState'
import { CourseBlocks } from './CourseBlocks'
import { CourseIndex, INFO_ID, type IndexCurrent } from './CourseIndex'
import { Drawer } from './Drawer'
import { toggled, useDrawerState, useStoredSet } from './drawerState'
import { FrameContext } from './frameContext'
import { MoodleCrumbs, MoodleTitle, type MoodleCrumb } from './MoodleParts'
import { MoodleMenu } from './MoodleMenu'

export interface MoodleTab {
  /** Path below the group's base: '' for Kurs, 'harmonogram', … */
  path: string
  label: string
  /** Tables that need room (Oceny, the game tabs): a wider page card. */
  wide?: boolean
}

/**
 * The Moodle frame of every group page (both roles), as on lms.amu.edu.pl: the course index
 * drawer on the left, the blocks drawer on the right, the course banner blurred behind, and one
 * page card in the middle. Group-level tabs get the card's head here (Moje grupy / group, the
 * group as h1, a meta line, the underline tabs); activity pages and Ogłoszenia draw their own
 * breadcrumb and title inside the card.
 */
export function MoodleFrame({
  outlet,
  groupName,
  home,
  tabs,
  titleActions,
  notice,
  children,
}: {
  outlet: CourseOutlet
  groupName: string
  /** The first crumb: Moje grupy. */
  home: MoodleCrumb & { to: string }
  tabs: MoodleTab[]
  /** Beside the group's title on the group tabs: the teacher's group menu or the archived chip. */
  titleActions?: ReactNode
  /** Under the meta line on the group tabs, e.g. the archived group notice. */
  notice?: ReactNode
  children: ReactNode
}) {
  const { base, groupId } = outlet
  const course = outlet.state.status === 'ready' ? outlet.state.data : null
  const location = useLocation()
  const scrollTo = useScrollTo()
  const pageRef = useRef<HTMLDivElement>(null)
  const tabsRef = useRef<HTMLElement>(null)
  const indexButton = useRef<HTMLButtonElement>(null)
  const blocksButton = useRef<HTMLButtonElement>(null)
  const indexClose = useRef<HTMLButtonElement>(null)
  const blocksClose = useRef<HTMLButtonElement>(null)
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null)
  const index = useDrawerState('qc-mdl-index-open', true)
  const blocks = useDrawerState('qc-mdl-blocks-open', false)
  const [focusIndex, setFocusIndex] = useState(0)
  const [focusBlocks, setFocusBlocks] = useState(0)
  const [collapsed, setCollapsed] = useStoredSet(`qc-mdl-index-collapsed:${groupId}`)

  const rest = location.pathname.startsWith(`${base}/`)
    ? location.pathname.slice(base.length + 1)
    : ''
  const activityId = rest.startsWith('aktywnosc/')
    ? decodeURIComponent(rest.slice('aktywnosc/'.length))
    : null
  const current: IndexCurrent =
    activityId !== null
      ? { kind: 'activity', id: activityId }
      : rest === 'ogloszenia' || rest === 'harmonogram'
        ? { kind: rest }
        : null
  // Activity pages and Ogłoszenia carry their own crumbs and title; the rest are group tabs.
  const inner = activityId !== null || rest === 'ogloszenia'
  const tab = tabs.find((item) => item.path === rest.split('/')[0])
  const overlay = !index.wide && (index.open || blocks.open)

  // The section holding the current activity opens in the index when the activity changes.
  const currentSection =
    course !== null && activityId !== null
      ? findActivity(course, activityId)?.section.id
      : undefined
  const [shownSection, setShownSection] = useState(currentSection)
  if (shownSection !== currentSection) {
    setShownSection(currentSection)
    if (currentSection !== undefined && collapsed.has(currentSection))
      setCollapsed((ids) => toggled(ids, currentSection))
  }

  // Covering the page, a drawer closes once a link in it (or anywhere) moved on.
  const [seenKey, setSeenKey] = useState(location.key)
  if (seenKey !== location.key) {
    setSeenKey(location.key)
    if (overlay) {
      index.setOpen(false)
      blocks.setOpen(false)
    }
  }

  // A new page starts at the card's top (the group shares one scroll position); a section link
  // (#sekcja-…) is scrolled to by the Kurs page. Focus left in a closed drawer moves to the card.
  useEffect(() => {
    // On a phone the tabs scroll sideways: keep the current one in view.
    const tabs = tabsRef.current
    const active = tabs?.querySelector('[aria-current="page"]')
    if (tabs != null && active != null) {
      const box = tabs.getBoundingClientRect()
      const at = active.getBoundingClientRect()
      if (at.left < box.left || at.right > box.right) tabs.scrollLeft += at.left - box.left - 16
    }
    const page = pageRef.current
    if (page === null) return
    if (document.activeElement?.closest('.blask-mdl-drawer:not([data-open])'))
      page.focus({ preventScroll: true })
    if (location.hash !== '' || page.getBoundingClientRect().top >= 0) return
    const head = parseFloat(getComputedStyle(page).getPropertyValue('--blask-head-h')) || 64
    scrollTo(page, -head - 16)
  }, [location.pathname, location.hash, scrollTo])

  function openIndex() {
    index.setOpen(true)
    if (!index.wide) blocks.setOpen(false)
    setFocusIndex((value) => value + 1)
  }

  function closeIndex() {
    index.setOpen(false)
    requestAnimationFrame(() => indexButton.current?.focus())
  }

  function openBlocks() {
    blocks.setOpen(true)
    if (!blocks.wide) index.setOpen(false)
    setFocusBlocks((value) => value + 1)
  }

  function closeBlocks() {
    blocks.setOpen(false)
    requestAnimationFrame(() => blocksButton.current?.focus())
  }

  const sectionIds = [INFO_ID, ...(course?.sections.map((section) => section.id) ?? [])]
  const banner = course?.banner ?? null
  const meta = [
    course?.code,
    course?.teacherName ? `Prowadzi: ${course.teacherName}` : '',
    course?.startsOn != null && course.endsOn !== null
      ? `Semestr: ${rangeLabel(course.startsOn, course.endsOn)}`
      : '',
  ].filter((part) => part !== undefined && part !== '')

  return (
    <div
      className="blask-mdl-shell"
      data-index={index.open || undefined}
      data-blocks={blocks.open || undefined}
    >
      {banner !== null && (
        <div aria-hidden="true" className="blask-mdl-backdrop">
          <img
            src={banner.url}
            alt=""
            decoding="async"
            style={{ objectPosition: `${banner.focusX * 100}% ${banner.focusY * 100}%` }}
          />
        </div>
      )}

      <Drawer
        side="start"
        open={index.open}
        overlay={!index.wide && index.open}
        label="Spis treści kursu"
        closeLabel="Zamknij spis treści kursu"
        onClose={closeIndex}
        focusToken={focusIndex}
        closeRef={indexClose}
        bar={
          <MoodleMenu
            label="Opcje spisu treści"
            className="ml-auto"
            items={[
              { label: 'Zwiń wszystko', onSelect: () => setCollapsed(() => new Set(sectionIds)) },
              { label: 'Rozwiń wszystko', onSelect: () => setCollapsed(() => new Set()) },
            ]}
          />
        }
      >
        <CourseIndex
          course={course}
          failed={
            outlet.state.status !== 'error'
              ? null
              : isNotAvailable(outlet.state.error)
                ? 'unavailable'
                : 'error'
          }
          base={base}
          current={current}
          collapsed={collapsed}
          onToggle={(id) => setCollapsed((ids) => toggled(ids, id))}
        />
      </Drawer>

      <div className="blask-mdl-center" inert={overlay}>
        <div className="blask-mdl-edges">
          {!index.open && (
            <button
              ref={indexButton}
              type="button"
              aria-label="Otwórz spis treści kursu"
              aria-expanded="false"
              onClick={openIndex}
              className="blask-mdl-edge blask-mdl-edge--start"
            >
              <IndexIcon className="size-[1.125rem]" />
              <span className="blask-mdl-edge__text" aria-hidden="true">
                Spis treści
              </span>
            </button>
          )}
          {!blocks.open && (
            <button
              ref={blocksButton}
              type="button"
              aria-label="Otwórz panel bloków: nadchodzące terminy i ogłoszenia"
              aria-expanded="false"
              onClick={openBlocks}
              className="blask-mdl-edge blask-mdl-edge--end"
            >
              <ChevronSideIcon side="left" className="size-[1.125rem]" />
              <span className="blask-mdl-edge__text" aria-hidden="true">
                Terminy
              </span>
            </button>
          )}
        </div>

        <div
          ref={pageRef}
          tabIndex={-1}
          className="blask-mdl-page"
          data-wide={tab?.wide || undefined}
        >
          <FrameContext.Provider value={{ actionsSlot }}>
            {inner ? (
              children
            ) : (
              <>
                <MoodleCrumbs items={[home, { label: groupName }]} />
                <MoodleTitle
                  actions={
                    <>
                      <div ref={setActionsSlot} className="contents" />
                      {titleActions}
                    </>
                  }
                >
                  {groupName}
                </MoodleTitle>
                {meta.length > 0 && <p className="blask-mdl-meta">{meta.join(' · ')}</p>}
                {notice !== undefined && <div className="mt-4">{notice}</div>}
                <nav ref={tabsRef} aria-label="Sekcje grupy" className="blask-mdl-tabs">
                  {tabs.map((item) => (
                    <NavLink
                      key={item.path}
                      to={item.path === '' ? base : `${base}/${item.path}`}
                      end={item.path === ''}
                      className="blask-mdl-tab"
                    >
                      {item.label}
                    </NavLink>
                  ))}
                </nav>
                <div className="blask-mdl-tabbody">{children}</div>
              </>
            )}
          </FrameContext.Provider>
        </div>
      </div>

      <Drawer
        side="end"
        open={blocks.open}
        overlay={!blocks.wide && blocks.open}
        label="Bloki kursu"
        closeLabel="Zamknij panel bloków"
        onClose={closeBlocks}
        focusToken={focusBlocks}
        closeRef={blocksClose}
      >
        {course !== null && <CourseBlocks course={course} base={base} />}
      </Drawer>

      {overlay && (
        <div
          aria-hidden="true"
          className="blask-mdl-scrim"
          onClick={index.open ? closeIndex : closeBlocks}
        />
      )}
    </div>
  )
}
