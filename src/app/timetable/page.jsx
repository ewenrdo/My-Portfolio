'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import courses from '../../assets/courses.json';

const STORAGE_KEY = 'timetable-config';
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const START_HOUR = 8;
const END_HOUR = 18;
const COMMON_CODES = courses.filter((course) => course.category === 'tronc_commun').map((course) => course.code);
const TRACKS = ['CRYPTO', 'DATA', 'LIBRE'];

function getTrackCourses(track) {
    if (track === 'CRYPTO') return [...COMMON_CODES, 'AP6'];
    if (track === 'DATA') return [...COMMON_CODES, 'PR6'];
    return courses.map((course) => course.code);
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

function formatWeek(date) {
    const end = new Date(date);
    end.setDate(date.getDate() + 5);
    return `${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} – ${end.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

export default function TimetablePage() {
    const [track, setTrack] = useState('CRYPTO');
    const [activeCodes, setActiveCodes] = useState(() => getTrackCourses('CRYPTO'));
    const [events, setEvents] = useState([]);
    const [weekStart, setWeekStart] = useState(() => new Date(2026, 8, 7));
    const [selectedDay, setSelectedDay] = useState(0);
    const [modalOpen, setModalOpen] = useState(false);
    const [preview, setPreview] = useState(false);
    const [initialized, setInitialized] = useState(false);
    const [shareUrl, setShareUrl] = useState('');
    const [notice, setNotice] = useState('');
    const [isMobile, setIsMobile] = useState(false);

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
        const params = new URLSearchParams(window.location.search);
        const sharedCourses = params.get('courses');
        const sharedTrack = params.get('track')?.toUpperCase();
        if (sharedCourses !== null || sharedTrack) {
            const sharedCodes = (sharedCourses || '').split(',').filter((code) => courses.some((course) => course.code === code));
            setTrack(TRACKS.includes(sharedTrack) ? sharedTrack : 'LIBRE');
            setActiveCodes(sharedCodes);
            setPreview(true);
        } else {
            try {
                const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
                if (saved && TRACKS.includes(saved.track) && Array.isArray(saved.courses)) {
                    setTrack(saved.track);
                    setActiveCodes(saved.courses.filter((code) => courses.some((course) => course.code === code)));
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
        Promise.all(activeCodes.map(async (code) => {
            const course = courses.find((item) => item.code === code);
            const response = await fetch(course.icsUrl);
            if (!response.ok) throw new Error(`Impossible de charger ${course.code}`);
            return parseIcs(await response.text(), course);
        })).then((sets) => {
            if (!cancelled) setEvents(sets.flat());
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
    const displayedDays = isMobile
        ? [selectedDay]
        : DAYS.map((_, index) => index);

    function selectTrack(nextTrack) {
        setTrack(nextTrack);
        setActiveCodes(getTrackCourses(nextTrack));
    }

    function toggleCourse(code) {
        setActiveCodes((current) => current.includes(code) ? current.filter((item) => item !== code) : [...current, code]);
    }

    function saveConfiguration() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ track, courses: activeCodes }));
        setModalOpen(false);
        setPreview(false);
        setNotice('Votre emploi du temps par défaut est enregistré.');
    }

    function makeShareLink() {
        const url = new URL('/timetable', window.location.origin);
        url.searchParams.set('courses', activeCodes.join(','));
        url.searchParams.set('track', track);
        setShareUrl(url.toString());
    }

    function changeWeek(amount) {
        setWeekStart((current) => {
            const next = new Date(current);
            next.setDate(next.getDate() + amount * 7);
            return next;
        });
    }

    return (
        <main className="timetable-page">
            <header className="timetable-toolbar">
                <div className="timetable-brand">
                    <Link href="/" className="timetable-home-link">← Accueil</Link>
                    <div>
                        <span className="timetable-eyebrow">Semestre 6 · {track}</span>
                        <h1>Mon emploi du temps</h1>
                    </div>
                </div>
                <div className="timetable-actions">
                    <button type="button" className="timetable-button is-secondary" onClick={() => setModalOpen(true)}>Configurer mon EDT</button>
                    <button type="button" className="timetable-button" onClick={makeShareLink}>Partager</button>
                </div>
            </header>

            {preview && (
                <div className="timetable-preview" role="status">
                    Aperçu d’un emploi du temps partagé.
                    <button type="button" className="timetable-button" onClick={saveConfiguration}>Définir comme mon emploi du temps par défaut</button>
                </div>
            )}
            {shareUrl && (
                <div className="timetable-share">
                    <label htmlFor="timetable-share-url">Lien de partage</label>
                    <input id="timetable-share-url" readOnly value={shareUrl} onFocus={(event) => event.target.select()} />
                    <button type="button" className="timetable-button is-secondary" onClick={() => {
                        navigator.clipboard?.writeText(shareUrl).then(() => setNotice('Lien copié.')).catch(() => setNotice('Sélectionnez le lien pour le copier.'));
                    }}>Copier</button>
                    <button type="button" className="timetable-icon-button" aria-label="Fermer le lien de partage" onClick={() => setShareUrl('')}>×</button>
                </div>
            )}

            <section className="timetable-calendar" aria-label="Calendrier hebdomadaire">
                <div className="timetable-calendar-head">
                    <div className="timetable-week-navigation">
                        <button type="button" className="timetable-icon-button" aria-label="Semaine précédente" onClick={() => changeWeek(-1)}>‹</button>
                        <h2>{formatWeek(weekStart)}</h2>
                        <button type="button" className="timetable-icon-button" aria-label="Semaine suivante" onClick={() => changeWeek(1)}>›</button>
                        <button type="button" className="timetable-button is-secondary" onClick={() => setWeekStart(getMonday(new Date()))}>Aujourd’hui</button>
                    </div>
                    <div className="timetable-mobile-days" role="tablist" aria-label="Choisir un jour">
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
                            return (
                                <section className="timetable-day-column" key={DAYS[dayIndex]} aria-label={DAY_NAMES[dayIndex]}>
                                    <h3 className="timetable-day-heading">{DAY_NAMES[dayIndex]} <span>{days[dayIndex].getDate()}</span></h3>
                                    <div className="timetable-day-canvas">
                                        {Array.from({ length: END_HOUR - START_HOUR }, (_, index) => <div className="timetable-hour-line" key={index} />)}
                                        {dayEvents.map((event) => {
                                            const minutes = event.start.getHours() * 60 + event.start.getMinutes() - START_HOUR * 60;
                                            const duration = (event.end - event.start) / 60000;
                                            const top = Math.max(0, minutes / 60 * 64);
                                            const height = Math.max(42, Math.min(duration / 60 * 64, 10 * 64 - top));
                                            const link = getVideoLink(event);
                                            return (
                                                <article className="timetable-event" key={`${event.course.code}-${event.title}-${event.start.toISOString()}`} style={{ '--course-color': event.course.color, top: `${top}px`, height: `${height}px` }}>
                                                    <strong>{event.course.code}</strong>
                                                    <span className="timetable-event-title">{event.title}</span>
                                                    <span>{formatTime(event.start)} – {formatTime(event.end)}</span>
                                                    <span className="timetable-event-location">{event.location}</span>
                                                    {link && <a className="timetable-join-link" href={link} target="_blank" rel="noopener noreferrer">Rejoindre la visio ↗</a>}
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
                    <section className="timetable-modal" role="dialog" aria-modal="true" aria-labelledby="timetable-modal-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer la configuration" onClick={() => setModalOpen(false)}>×</button>
                        <span className="timetable-eyebrow">Personnalisation</span>
                        <h2 id="timetable-modal-title">Configurez votre emploi du temps</h2>
                        <p>Choisissez un parcours de départ puis ajustez librement les matières.</p>
                        <div className="timetable-track-options" role="group" aria-label="Parcours">
                            {TRACKS.map((item) => <button type="button" className={track === item ? 'is-selected' : ''} aria-pressed={track === item} key={item} onClick={() => selectTrack(item)}>{item}</button>)}
                        </div>
                        <div className="timetable-course-options">
                            {courses.map((course) => (
                                <label key={course.code}>
                                    <input type="checkbox" checked={activeCodes.includes(course.code)} onChange={() => toggleCourse(course.code)} />
                                    <span className="timetable-course-dot" style={{ '--course-color': course.color }} />
                                    <span><strong>{course.code}</strong> — {course.name}</span>
                                </label>
                            ))}
                        </div>
                        <div className="timetable-modal-footer">
                            <button type="button" className="timetable-button is-secondary" onClick={() => setModalOpen(false)}>Annuler</button>
                            <button type="button" className="timetable-button" onClick={saveConfiguration}>Enregistrer mon EDT</button>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}
