'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import courses from '../../assets/courses.json';

const STORAGE_KEY = 'timetable-config';
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const START_HOUR = 8;
const END_HOUR = 18;
const TRACKS = ['CRYPTO', 'DATA', 'LIBRE'];
const ALWAYS_DISPLAYED_COURSES = courses.filter((course) => course.alwaysDisplayed);
const SELECTABLE_COURSES = courses.filter((course) => !course.alwaysDisplayed);

function getTrackCourses(track) {
    if (track === 'CRYPTO') return ['PR6', 'CR6', 'SI6', 'AC6', 'LO6'];
    if (track === 'DATA') return ['BD6', 'LO6', 'OP6', 'ST6'];
    return ['GAS6', 'AC6', 'LO6'];
}

function layoutOverlappingEvents(dayEvents) {
    const sorted = [...dayEvents].sort((first, second) => first.start - second.start || second.end - first.end);
    const positioned = [];
    let cluster = [];
    let clusterEnd = null;

    function assignCluster() {
        if (!cluster.length) return;
        const laneEnds = [];
        const assigned = cluster.map((event) => {
            let lane = laneEnds.findIndex((end) => end <= event.start);
            if (lane === -1) lane = laneEnds.length;
            laneEnds[lane] = event.end;
            return { event, lane };
        });
        assigned.forEach(({ event, lane }) => positioned.push({ ...event, lane, laneCount: laneEnds.length }));
    }

    sorted.forEach((event) => {
        if (cluster.length && event.start >= clusterEnd) {
            assignCluster();
            cluster = [];
            clusterEnd = null;
        }
        cluster.push(event);
        clusterEnd = clusterEnd ? new Date(Math.max(clusterEnd, event.end)) : event.end;
    });
    assignCluster();
    return positioned;
}

function getMonday(date) {
    const monday = new Date(date);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    monday.setHours(0, 0, 0, 0);
    return monday;
}

function parseIcsDate(value) {
    const match = value?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z?$/);
    if (!match) return null;
    const [, year, month, day, hours, minutes, seconds] = match;
    return new Date(Number(year), Number(month) - 1, Number(day), Number(hours), Number(minutes), Number(seconds));
}

function parseIcs(ics, course) {
    const unfolded = ics.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
    const events = [];
    let current = null;

    unfolded.forEach((line) => {
        if (line === 'BEGIN:VEVENT') {
            current = {};
            return;
        }
        if (line === 'END:VEVENT') {
            if (current?.start && current?.end) {
                events.push({
                    ...current,
                    start: parseIcsDate(current.start),
                    end: parseIcsDate(current.end),
                    course,
                });
            }
            current = null;
            return;
        }
        if (!current) return;
        const separator = line.indexOf(':');
        if (separator < 0) return;
        const property = line.slice(0, separator).split(';')[0];
        const value = line.slice(separator + 1).replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';');
        if (property === 'SUMMARY') current.title = value;
        if (property === 'DTSTART') current.start = value;
        if (property === 'DTEND') current.end = value;
        if (property === 'RRULE') current.rrule = value;
        if (property === 'LOCATION') current.location = value;
        if (property === 'DESCRIPTION') current.description = value;
    });

    return events.filter((event) => event.start && event.end);
}

function expandEvents(events, weekStart) {
    return events.flatMap((event) => {
        const weekdays = event.rrule?.match(/BYDAY=([^;]+)/)?.[1]?.split(',') || [];
        if (!weekdays.length) {
            return event.start >= weekStart && event.start < new Date(weekStart.getTime() + 7 * 86400000) ? [event] : [];
        }
        return DAYS.flatMap((day, index) => {
            const date = new Date(weekStart);
            date.setDate(weekStart.getDate() + index);
            if (!weekdays.includes(day) || date < new Date(event.start.getFullYear(), event.start.getMonth(), event.start.getDate())) return [];
            const start = new Date(date);
            start.setHours(event.start.getHours(), event.start.getMinutes(), event.start.getSeconds(), 0);
            const end = new Date(start.getTime() + event.end.getTime() - event.start.getTime());
            return [{ ...event, start, end }];
        });
    }).sort((first, second) => first.start - second.start);
}

function formatTime(date) {
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function getVideoLink(event) {
    const value = `${event.location || ''} ${event.description || ''}`;
    const match = value.match(/https?:\/\/[^\s<>"']+/i)?.[0]?.replace(/[),.;]+$/, '');
    if (!match) return null;
    try {
        const url = new URL(match);
        return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
    } catch {
        return null;
    }
}

function getResourceLink(event) {
    const value = event?.course?.resourceUrl;
    if (!value) return null;
    try {
        const url = new URL(value, window.location.origin);
        return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
    } catch {
        return null;
    }
}

function formatWeek(date) {
    const end = new Date(date);
    end.setDate(date.getDate() + 5);
    return `${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} – ${end.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

export default function TimetablePage() {
    const [track, setTrack] = useState('CRYPTO');
    const [activeCodes, setActiveCodes] = useState(() => getTrackCourses('CRYPTO'));
    const [events, setEvents] = useState([]);
    const [lastSyncedAt, setLastSyncedAt] = useState(null);
    const [weekStart, setWeekStart] = useState(() => new Date(2026, 8, 7));
    const [selectedDay, setSelectedDay] = useState(0);
    const [modalOpen, setModalOpen] = useState(false);
    const [preview, setPreview] = useState(false);
    const [initialized, setInitialized] = useState(false);
    const [shareUrl, setShareUrl] = useState('');
    const [shareOpen, setShareOpen] = useState(false);
    const [copyStatus, setCopyStatus] = useState('');
    const [notice, setNotice] = useState('');
    const [isMobile, setIsMobile] = useState(false);
    const [viewMode, setViewMode] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedEvent, setSelectedEvent] = useState(null);
    const dialogRef = useRef(null);
    const focusReturnRef = useRef(null);

    useEffect(() => {
        const media = window.matchMedia('(max-width: 700px)');
        const updateViewport = () => setIsMobile(media.matches);
        updateViewport();
        media.addEventListener('change', updateViewport);
        return () => media.removeEventListener('change', updateViewport);
    }, []);

    useEffect(() => {
        const now = new Date();
        setWeekStart(getMonday(now));
        setSelectedDay(Math.min(5, Math.max(0, now.getDay() - 1)));
    }, []);

    useEffect(() => {
        const dialogIsOpen = modalOpen || shareOpen || Boolean(selectedEvent);
        if (!dialogIsOpen) {
            if (focusReturnRef.current?.isConnected) focusReturnRef.current.focus();
            focusReturnRef.current = null;
            return undefined;
        }

        const dialog = dialogRef.current;
        if (!dialog) return undefined;
        const focusableSelector = 'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';
        const focusableElements = Array.from(dialog.querySelectorAll(focusableSelector));
        (focusableElements[0] || dialog).focus();

        function handleDialogKeyDown(event) {
            if (event.key === 'Escape') {
                event.preventDefault();
                setModalOpen(false);
                setShareOpen(false);
                setSelectedEvent(null);
                return;
            }
            if (event.key !== 'Tab') return;

            const currentFocusable = Array.from(dialog.querySelectorAll(focusableSelector));
            if (!currentFocusable.length) {
                event.preventDefault();
                dialog.focus();
                return;
            }

            const first = currentFocusable[0];
            const last = currentFocusable[currentFocusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }

        dialog.addEventListener('keydown', handleDialogKeyDown);
        return () => dialog.removeEventListener('keydown', handleDialogKeyDown);
    }, [modalOpen, shareOpen, selectedEvent]);

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const sharedCourses = params.get('courses');
        const sharedTrack = params.get('track')?.toUpperCase();
        if (sharedCourses !== null || sharedTrack) {
            const sharedCodes = (sharedCourses || '').split(',').filter((code) => SELECTABLE_COURSES.some((course) => course.code === code));
            setTrack(TRACKS.includes(sharedTrack) ? sharedTrack : 'LIBRE');
            setActiveCodes(sharedCodes);
            setPreview(true);
        } else {
            try {
                const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
                if (saved && TRACKS.includes(saved.track) && Array.isArray(saved.courses)) {
                    setTrack(saved.track);
                    setActiveCodes(saved.courses.filter((code) => SELECTABLE_COURSES.some((course) => course.code === code)));
                } else {
                    setModalOpen(true);
                }
            } catch {
                setModalOpen(true);
            }
        }
        setInitialized(true);
    }, []);

    useEffect(() => {
        if (!initialized) return;
        let cancelled = false;
        setLastSyncedAt(null);
        const coursesToLoad = [
            ...ALWAYS_DISPLAYED_COURSES,
            ...activeCodes.map((code) => SELECTABLE_COURSES.find((course) => course.code === code)).filter(Boolean),
        ];
        Promise.all(coursesToLoad.map(async (course) => {
            const response = await fetch(course.icsUrl);
            if (!response.ok) throw new Error(`Impossible de charger ${course.code}`);
            return parseIcs(await response.text(), course);
        })).then((sets) => {
            if (!cancelled) {
                setEvents(sets.flat());
                setLastSyncedAt(new Date());
            }
        }).catch(() => {
            if (!cancelled) {
                setEvents([]);
                setNotice('Certains horaires n’ont pas pu être chargés.');
            }
        });
        return () => { cancelled = true; };
    }, [activeCodes, initialized]);

    const weekEvents = useMemo(() => expandEvents(events, weekStart), [events, weekStart]);
    const days = useMemo(() => DAYS.map((_, index) => {
        const date = new Date(weekStart);
        date.setDate(weekStart.getDate() + index);
        return date;
    }), [weekStart]);
    const activeView = viewMode || (isMobile ? 'day' : 'week');
    const displayedDays = activeView === 'day'
        ? [selectedDay]
        : DAYS.map((_, index) => index);

    function selectTrack(nextTrack) {
        setTrack(nextTrack);
        setActiveCodes(getTrackCourses(nextTrack));
    }

    function toggleCourse(code) {
        setActiveCodes((current) => current.includes(code) ? current.filter((item) => item !== code) : [...current, code]);
    }

    function openEventDetails(event) {
        focusReturnRef.current = document.activeElement;
        setSelectedEvent(event);
    }

    function saveConfiguration() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ track, courses: activeCodes }));
        setModalOpen(false);
        setPreview(false);
        setNotice('Votre emploi du temps par défaut est enregistré.');
    }

    async function copyShareLink(url) {
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(url);
            setCopyStatus('Lien copié dans le presse-papiers.');
        } catch {
            setCopyStatus('La copie automatique est indisponible : sélectionnez le lien pour le copier.');
        }
    }

    function makeShareLink() {
        focusReturnRef.current = document.activeElement;
        const url = new URL('/timetable', window.location.origin);
        url.searchParams.set('courses', activeCodes.join(','));
        url.searchParams.set('track', track);
        setShareUrl(url.toString());
        setShareOpen(true);
        setCopyStatus('Copie du lien…');
        copyShareLink(url.toString());
    }

    function changeWeek(amount) {
        setWeekStart((current) => {
            const next = new Date(current);
            next.setDate(next.getDate() + amount * 7);
            return next;
        });
    }

    function changeDay(amount) {
        const nextDay = selectedDay + amount;
        if (nextDay < 0) {
            setSelectedDay(DAYS.length - 1);
            changeWeek(-1);
        } else if (nextDay >= DAYS.length) {
            setSelectedDay(0);
            changeWeek(1);
        } else {
            setSelectedDay(nextDay);
        }
    }

    function showToday() {
        const now = new Date();
        setWeekStart(getMonday(now));
        setSelectedDay(Math.min(DAYS.length - 1, Math.max(0, now.getDay() - 1)));
    }

    return (
        <main className="timetable-page">
            <header className="timetable-toolbar">
                <div className="timetable-brand">
                    <div>
                        <span className="timetable-eyebrow">Semestre 6 · {track}</span>
                        <h1>Emploi du temps</h1>
                    </div>
                </div>
                <div className="timetable-actions">
                    <button type="button" className="timetable-config-button" aria-label="Configurer mon EDT" title="Configurer mon EDT" onClick={(event) => {
                        focusReturnRef.current = event.currentTarget;
                        setModalOpen(true);
                    }}>
                        <i className="fas fa-cog" aria-hidden="true" />
                    </button>
                    <button type="button" className="timetable-button timetable-share-button" onClick={makeShareLink}>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <circle cx="18" cy="5" r="3" />
                            <circle cx="6" cy="12" r="3" />
                            <circle cx="18" cy="19" r="3" />
                            <path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4" />
                        </svg>
                        <span>Partager</span>
                    </button>
                </div>
            </header>
            <Link href="/" className="timetable-home-floating" aria-label="Retour à l’accueil" title="Retour à l’accueil">
                <i className="fas fa-home" aria-hidden="true" />
            </Link>

            {preview && (
                <div className="timetable-preview" role="status">
                    Aperçu d’un emploi du temps partagé.
                    <button type="button" className="timetable-button" onClick={saveConfiguration}>Définir comme mon emploi du temps par défaut</button>
                </div>
            )}
            <section className="timetable-calendar" aria-label="Calendrier hebdomadaire">
                <div className="timetable-calendar-head">
                    <div className="timetable-week-navigation">
                        <button type="button" className="timetable-icon-button" aria-label={activeView === 'day' ? 'Jour précédent' : 'Semaine précédente'} title={activeView === 'day' ? 'Jour précédent' : 'Semaine précédente'} onClick={() => activeView === 'day' ? changeDay(-1) : changeWeek(-1)}>
                            <i className="fas fa-chevron-left" aria-hidden="true" />
                        </button>
                        <h2>{activeView === 'day'
                            ? days[selectedDay].toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
                            : formatWeek(weekStart)}</h2>
                        <button type="button" className="timetable-icon-button" aria-label={activeView === 'day' ? 'Jour suivant' : 'Semaine suivante'} title={activeView === 'day' ? 'Jour suivant' : 'Semaine suivante'} onClick={() => activeView === 'day' ? changeDay(1) : changeWeek(1)}>
                            <i className="fas fa-chevron-right" aria-hidden="true" />
                        </button>
                    </div>
                    <div className="timetable-calendar-controls">
                        <div className="timetable-view-switch" role="group" aria-label="Choisir le mode d’affichage">
                            <button type="button" className={`timetable-icon-button ${activeView === 'day' ? 'is-selected' : ''}`} aria-label="Vue jour" title="Vue jour" aria-pressed={activeView === 'day'} onClick={() => setViewMode('day')}>
                                <i className="fas fa-calendar-day" aria-hidden="true" />
                            </button>
                            <button type="button" className={`timetable-icon-button ${activeView === 'week' ? 'is-selected' : ''}`} aria-label="Vue semaine" title="Vue semaine" aria-pressed={activeView === 'week'} onClick={() => setViewMode('week')}>
                                <i className="fas fa-calendar-week" aria-hidden="true" />
                            </button>
                        </div>
                        <button type="button" className="timetable-button is-secondary" onClick={showToday}>Aujourd’hui</button>
                    </div>
                    <div className={`timetable-mobile-days ${activeView === 'day' ? 'is-visible' : ''}`} role="tablist" aria-label="Choisir un jour">
                        {days.map((date, index) => (
                            <button type="button" role="tab" aria-selected={selectedDay === index} className={selectedDay === index ? 'is-selected' : ''} key={DAYS[index]} onClick={() => setSelectedDay(index)}>
                                {date.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })}
                            </button>
                        ))}
                    </div>
                </div>
                {notice && <p className="timetable-notice" role="status">{notice}</p>}
                <div className="timetable-grid-scroll">
                    <div className="timetable-grid" style={{ '--visible-days': displayedDays.length }}>
                        <div className="timetable-time-column">
                            <div className="timetable-day-spacer" />
                            {Array.from({ length: END_HOUR - START_HOUR }, (_, index) => <span key={index}>{`${String(START_HOUR + index).padStart(2, '0')}:00`}</span>)}
                        </div>
                        {displayedDays.map((dayIndex) => {
                            const dayEvents = weekEvents.filter((event) => event.start.getDay() === (dayIndex + 1) % 7);
                            const positionedEvents = layoutOverlappingEvents(dayEvents);
                            return (
                                <section className="timetable-day-column" key={DAYS[dayIndex]} aria-label={DAY_NAMES[dayIndex]}>
                                    <h3 className="timetable-day-heading">{DAY_NAMES[dayIndex]} <span>{days[dayIndex].getDate()}</span></h3>
                                    <div className="timetable-day-canvas">
                                        {Array.from({ length: END_HOUR - START_HOUR }, (_, index) => <div className="timetable-hour-line" key={index} />)}
                                        {positionedEvents.map((event) => {
                                            const minutes = event.start.getHours() * 60 + event.start.getMinutes() - START_HOUR * 60;
                                            const duration = (event.end - event.start) / 60000;
                                            const top = Math.max(0, minutes / 60 * 64);
                                            const height = Math.max(1, Math.min(duration / 60 * 64, 10 * 64 - top));
                                            return (
                                                <article
                                                    className="timetable-event"
                                                    key={`${event.course.code}-${event.title}-${event.start.toISOString()}`}
                                                    role="button"
                                                    tabIndex={0}
                                                    aria-label={`${event.course.name}, ${formatTime(event.start)} à ${formatTime(event.end)}. Afficher les détails`}
                                                    onClick={() => openEventDetails(event)}
                                                    onKeyDown={(keyboardEvent) => {
                                                        if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') {
                                                            keyboardEvent.preventDefault();
                                                            openEventDetails(event);
                                                        }
                                                    }}
                                                    style={{
                                                        '--course-color': event.course.color,
                                                        top: `${top}px`,
                                                        height: `${height}px`,
                                                        left: `calc(${(event.lane * 100) / event.laneCount}% + 3px)`,
                                                        width: `calc(${100 / event.laneCount}% - 6px)`,
                                                    }}
                                                >
                                                    <strong>{event.course.code}</strong>
                                                    <span className="timetable-event-title">{event.title}</span>
                                                    <span>{formatTime(event.start)} – {formatTime(event.end)}</span>
                                                    <span className="timetable-event-location">{event.location}</span>
                                                </article>
                                            );
                                        })}
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                    {!activeCodes.length && <p className="timetable-empty">Aucune matière sélectionnée. Configurez votre emploi du temps pour commencer.</p>}
                </div>
            </section>

            {modalOpen && (
                <div className="timetable-modal-backdrop" role="presentation">
                    <section className="timetable-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="timetable-modal-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer la configuration" onClick={() => setModalOpen(false)}>×</button>
                        <span className="timetable-eyebrow">Personnalisation</span>
                        <h2 id="timetable-modal-title">Configurez votre emploi du temps</h2>
                        <p>Sélectionnez les options à afficher dans l'emploi du temps</p>
                        <div className="timetable-track-options" role="group" aria-label="Parcours">
                            {TRACKS.map((item) => <button type="button" className={track === item ? 'is-selected' : ''} aria-pressed={track === item} key={item} onClick={() => selectTrack(item)}>{item}</button>)}
                        </div>
                        <label className="timetable-search">
                            <span>Rechercher une option</span>
                            <input type="search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Nom ou code matière" />
                        </label>
                        <div className="timetable-course-options">
                            {SELECTABLE_COURSES.filter((course) => `${course.name} ${course.code}`.toLocaleLowerCase('fr').includes(searchTerm.trim().toLocaleLowerCase('fr'))).map((course) => (
                                <label key={course.code}>
                                    <input type="checkbox" checked={activeCodes.includes(course.code)} onChange={() => toggleCourse(course.code)} />
                                    <span className="timetable-course-dot" style={{ '--course-color': course.color }} />
                                    <span className="timetable-course-label"><strong>{course.name}</strong><small>{course.code}</small></span>
                                </label>
                            ))}
                            {!SELECTABLE_COURSES.some((course) => `${course.name} ${course.code}`.toLocaleLowerCase('fr').includes(searchTerm.trim().toLocaleLowerCase('fr'))) && <p className="timetable-no-results">Aucune option trouvée.</p>}
                        </div>
                        <div className="timetable-modal-footer">
                            <button type="button" className="timetable-button is-secondary" onClick={() => setModalOpen(false)}>Annuler</button>
                            <button type="button" className="timetable-button" onClick={saveConfiguration}>Enregistrer mon EDT</button>
                        </div>
                    </section>
                </div>
            )}

            {shareOpen && (
                <div className="timetable-modal-backdrop" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setShareOpen(false);
                }}>
                    <section className="timetable-modal timetable-share-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="timetable-share-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer le partage" onClick={() => setShareOpen(false)}>×</button>
                        <span className="timetable-share-emoji" role="img" aria-label="Presse-papiers">📋</span>
                        <h2 id="timetable-share-title">Partager mon emploi du temps</h2>
                        <p>{copyStatus || 'Partagez ce lien avec vos camarades.'}</p>
                        <label className="timetable-share-field" htmlFor="timetable-share-url">Lien de partage</label>
                        <input id="timetable-share-url" className="timetable-share-input" readOnly value={shareUrl} onFocus={(event) => event.target.select()} onClick={(event) => event.target.select()} />
                        <div className="timetable-modal-footer">
                            <button type="button" className="timetable-button is-secondary" onClick={() => setShareOpen(false)}>Fermer</button>
                            <button type="button" className="timetable-button" onClick={() => copyShareLink(shareUrl)}>Copier le lien</button>
                        </div>
                    </section>
                </div>
            )}

            {selectedEvent && (
                <div className="timetable-modal-backdrop" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setSelectedEvent(null);
                }}>
                    <section className="timetable-modal timetable-event-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="timetable-event-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer les détails" onClick={() => setSelectedEvent(null)}>×</button>
                        <span className="timetable-event-code" style={{ '--course-color': selectedEvent.course.color }}>{selectedEvent.course.code}</span>
                        <h2 id="timetable-event-title">{selectedEvent.course.name}</h2>
                        <p className="timetable-event-detail-title">{selectedEvent.title}</p>
                        <p>{selectedEvent.start.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {formatTime(selectedEvent.start)} – {formatTime(selectedEvent.end)}</p>
                        {selectedEvent.location && <p><strong>Lieu :</strong> {selectedEvent.location}</p>}
                        {selectedEvent.description && <p className="timetable-event-description">{selectedEvent.description}</p>}
                        <div className="timetable-event-links">
                            {getVideoLink(selectedEvent) && <a className="timetable-button is-visio" style={{ '--course-color': selectedEvent.course.color }} href={getVideoLink(selectedEvent)} target="_blank" rel="noopener noreferrer">Rejoindre la visio ↗</a>}
                            {getResourceLink(selectedEvent) && <a className="timetable-button is-secondary" href={getResourceLink(selectedEvent)} target="_blank" rel="noopener noreferrer">Ressources du cours ↗</a>}
                        </div>
                        <small className="timetable-last-synced">
                            Dernière synchronisation : {lastSyncedAt ? lastSyncedAt.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'en cours'}
                        </small>
                    </section>
                </div>
            )}
        </main>
    );
}
