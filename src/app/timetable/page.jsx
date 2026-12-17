'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import courses from '../../assets/courses.json';
import { ICS_SOURCES, mergeEvents, parseIcs } from '../../lib/timetable';

const STORAGE_KEY = 'timetable-config';
const ADMIN_STORAGE_KEY = 'timetable-admin-session';
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const START_HOUR = 8;
const END_HOUR = 18;
const TRACKS = ['CRYPTO', 'DATA', 'LIBRE'];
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

function formatTime(date) {
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function toLocalDateTime(date) {
    const pad = (value) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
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
    const [overrides, setOverrides] = useState({ customEvents: [], modifiedEvents: {}, hiddenEventIds: [], cancelledEventIds: [] });
    const [isAdmin, setIsAdmin] = useState(false);
    const [adminToken, setAdminToken] = useState('');
    const [adminSecret, setAdminSecret] = useState('');
    const [adminOpen, setAdminOpen] = useState(false);
    const [adminError, setAdminError] = useState('');
    const [editorOpen, setEditorOpen] = useState(false);
    const [editingEvent, setEditingEvent] = useState(null);
    const [eventForm, setEventForm] = useState({ courseCode: 'DLMI', title: '', start: '', end: '', location: '', description: '' });
    const [hiddenEventsOpen, setHiddenEventsOpen] = useState(false);
    const [savingEvent, setSavingEvent] = useState(false);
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
        const secret = sessionStorage.getItem(ADMIN_STORAGE_KEY);
        if (secret) {
            setAdminToken(secret);
            setIsAdmin(true);
        }
    }, []);

    useEffect(() => {
        const dialogIsOpen = modalOpen || shareOpen || Boolean(selectedEvent) || adminOpen || editorOpen || hiddenEventsOpen;
        if (!dialogIsOpen) {
            if (focusReturnRef.current?.isConnected) focusReturnRef.current.focus();
            focusReturnRef.current = null;
            return undefined;
        }

        const dialog = dialogRef.current;
        if (!dialog) return undefined;
        const focusableSelector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, a[href], [tabindex]:not([tabindex="-1"])';
        const focusableElements = Array.from(dialog.querySelectorAll(focusableSelector));
        (dialog.querySelector('[autofocus]') || focusableElements[0] || dialog).focus();

        function handleDialogKeyDown(event) {
            if (event.key === 'Escape') {
                event.preventDefault();
                setModalOpen(false);
                setShareOpen(false);
                setSelectedEvent(null);
                setAdminOpen(false);
                setEditorOpen(false);
                setHiddenEventsOpen(false);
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
    }, [modalOpen, shareOpen, selectedEvent, adminOpen, editorOpen, hiddenEventsOpen]);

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
        const calendarRequest = Promise.all(ICS_SOURCES.map(async (url) => {
            const response = await fetch(`/api/ics?url=${encodeURIComponent(url)}`);
            if (!response.ok) throw new Error('Impossible de charger le calendrier');
            return parseIcs(await response.text(), courses);
        }));
        const overridesRequest = fetch('/api/overrides', { cache: 'no-store' })
            .then((response) => {
                if (!response.ok) throw new Error('Modifications indisponibles');
                return response.json();
            })
            .catch(() => {
                if (!cancelled) setNotice('Les modifications partagées sont temporairement indisponibles.');
                return { customEvents: [], modifiedEvents: {}, hiddenEventIds: [], cancelledEventIds: [] };
            });
        Promise.all([calendarRequest, overridesRequest]).then(([sets, nextOverrides]) => {
            if (!cancelled) {
                setEvents(sets.flat());
                setOverrides(nextOverrides);
                setLastSyncedAt(new Date());
            }
        }).catch(() => {
            if (!cancelled) {
                setEvents([]);
                setNotice('Certains horaires n’ont pas pu être chargés.');
            }
        });
        return () => { cancelled = true; };
    }, [initialized]);

    useEffect(() => {
        if (!initialized) return undefined;
        const refreshOverrides = async () => {
            try {
                const response = await fetch('/api/overrides', { cache: 'no-store' });
                if (response.ok) setOverrides(await response.json());
            } catch {
                setNotice('Les modifications partagées sont temporairement indisponibles.');
            }
        };
        const interval = window.setInterval(refreshOverrides, 15000);
        document.addEventListener('visibilitychange', refreshOverrides);
        return () => {
            window.clearInterval(interval);
            document.removeEventListener('visibilitychange', refreshOverrides);
        };
    }, [initialized]);

    const { events: weekEvents, hiddenEvents } = useMemo(
        () => mergeEvents(events, overrides, weekStart, activeCodes, courses),
        [events, overrides, weekStart, activeCodes],
    );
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

    function openEventEditor(event = null) {
        focusReturnRef.current = document.activeElement;
        setEditingEvent(event);
        setEventForm({
            courseCode: event?.course.code || 'DLMI',
            title: event?.title || '',
            start: event ? toLocalDateTime(event.start) : '',
            end: event ? toLocalDateTime(event.end) : '',
            location: event?.location || '',
            description: event?.description || '',
        });
        setNotice('');
        setEditorOpen(true);
    }

    async function verifyAdmin(event) {
        event.preventDefault();
        setAdminError('');
        try {
            const response = await fetch('/api/admin/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ secret: adminSecret }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Mot de passe incorrect.');
            sessionStorage.setItem(ADMIN_STORAGE_KEY, data.sessionToken);
            setAdminToken(data.sessionToken);
            setIsAdmin(true);
            setAdminOpen(false);
            setAdminSecret('');
        } catch (error) {
            setAdminError(error.message || 'Connexion impossible.');
        }
    }

    async function saveEvent(event) {
        event.preventDefault();
        setSavingEvent(true);
        setNotice('');
        const action = !editingEvent ? 'add-custom' : editingEvent.isCustom ? 'update-custom' : 'modify';
        const payload = {
            courseCode: eventForm.courseCode,
            title: eventForm.title.trim(),
            start: eventForm.start,
            end: eventForm.end,
            location: eventForm.location.trim(),
            description: eventForm.description.trim(),
        };
        try {
            const response = await fetch('/api/overrides', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + adminToken,
                },
                body: JSON.stringify({
                    action,
                    id: editingEvent?.occurrenceId,
                    event: payload,
                }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Enregistrement impossible.');
            setOverrides(data);
            setEditorOpen(false);
            setSelectedEvent(null);
            setNotice('Les modifications sont visibles par tous les visiteurs.');
        } catch (error) {
            setNotice(error.message || 'Enregistrement impossible.');
        } finally {
            setSavingEvent(false);
        }
    }

    async function changeOverride(method, action, id) {
        try {
            const response = await fetch('/api/overrides', {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + adminToken,
                },
                body: JSON.stringify({ action, id }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Modification impossible.');
            setOverrides(data);
            setSelectedEvent(null);
            setHiddenEventsOpen(false);
            setNotice('Les modifications sont visibles par tous les visiteurs.');
        } catch (error) {
            setNotice(error.message || 'Modification impossible.');
        }
    }

    function logoutAdmin() {
        sessionStorage.removeItem(ADMIN_STORAGE_KEY);
        setAdminToken('');
        setAdminSecret('');
        setIsAdmin(false);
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
                    <button type="button" className={`timetable-config-button ${isAdmin ? 'is-admin' : ''}`} aria-label={isAdmin ? 'Afficher les événements masqués' : 'Connexion administrateur'} title={isAdmin ? 'Mode administrateur' : 'Connexion administrateur'} onClick={(event) => {
                        focusReturnRef.current = event.currentTarget;
                        if (isAdmin) setHiddenEventsOpen(true);
                        else {
                            setAdminError('');
                            setAdminOpen(true);
                        }
                    }}>
                        <i className={`fas ${isAdmin ? 'fa-lock-open' : 'fa-lock'}`} aria-hidden="true" />
                    </button>
                    <button type="button" className="timetable-config-button" aria-label="Configurer mon EDT" title="Configurer mon EDT" onClick={(event) => {
                        focusReturnRef.current = event.currentTarget;
                        setModalOpen(true);
                    }}>
                        <i className="fas fa-cog" aria-hidden="true" />
                    </button>
                    {isAdmin && <button type="button" className="timetable-button" onClick={() => openEventEditor()}>+ Ajouter</button>}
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
            {isAdmin && (
                <div className="timetable-admin-banner" role="status">
                    <strong>Mode Admin actif</strong>
                    <button type="button" className="timetable-button is-secondary" onClick={() => setHiddenEventsOpen(true)}>Événements masqués</button>
                    <button type="button" className="timetable-button is-secondary" onClick={logoutAdmin}>Déconnexion</button>
                </div>
            )}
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
                                                    className={`timetable-event ${event.isOverridden ? 'is-overridden' : ''} ${event.isCustom ? 'is-custom' : ''} ${event.isCancelled ? 'is-cancelled' : ''}`}
                                                    key={event.occurrenceId}
                                                    title={event.isCancelled ? 'Annulé' : event.isOverridden ? 'Modifié manuellement' : event.isCustom ? 'Ajouté manuellement' : undefined}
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
                                                    {event.isCancelled && <span className="timetable-cancelled-banner">Annulé</span>}
                                                    {!event.isCancelled && (event.isOverridden || event.isCustom) && (
                                                        <span className="timetable-event-badge">{event.isOverridden ? 'Modifié' : 'Ajouté'}</span>
                                                    )}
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

            {adminOpen && (
                <div className="timetable-modal-backdrop" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setAdminOpen(false);
                }}>
                    <section className="timetable-modal timetable-admin-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="timetable-admin-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer la connexion" onClick={() => setAdminOpen(false)}>×</button>
                        <span className="timetable-eyebrow">Accès réservé</span>
                        <h2 id="timetable-admin-title">Connexion administrateur</h2>
                        <form onSubmit={verifyAdmin}>
                            <label className="timetable-search">
                                <span>Mot de passe administrateur</span>
                                <input autoFocus type="password" autoComplete="current-password" value={adminSecret} onChange={(event) => setAdminSecret(event.target.value)} required />
                            </label>
                            {adminError && <p className="timetable-form-error" role="alert">{adminError}</p>}
                            <div className="timetable-modal-footer">
                                <button type="button" className="timetable-button is-secondary" onClick={() => setAdminOpen(false)}>Annuler</button>
                                <button type="submit" className="timetable-button">Se connecter</button>
                            </div>
                        </form>
                    </section>
                </div>
            )}

            {editorOpen && (
                <div className="timetable-modal-backdrop" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setEditorOpen(false);
                }}>
                    <section className="timetable-modal timetable-editor-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="timetable-editor-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer le formulaire" onClick={() => setEditorOpen(false)}>×</button>
                        <span className="timetable-eyebrow">Mode administrateur</span>
                        <h2 id="timetable-editor-title">{editingEvent ? 'Modifier l’événement' : 'Ajouter un événement'}</h2>
                        <form onSubmit={saveEvent}>
                            <label className="timetable-search">
                                <span>Matière</span>
                                <select value={eventForm.courseCode} onChange={(event) => setEventForm({ ...eventForm, courseCode: event.target.value })}>
                                    {courses.map((course) => <option value={course.code} key={course.code}>{course.code} · {course.name}</option>)}
                                </select>
                            </label>
                            <label className="timetable-search">
                                <span>Titre</span>
                                <input value={eventForm.title} onChange={(event) => setEventForm({ ...eventForm, title: event.target.value })} maxLength={200} required />
                            </label>
                            <div className="timetable-form-row">
                                <label className="timetable-search">
                                    <span>Début</span>
                                    <input type="datetime-local" value={eventForm.start} onChange={(event) => setEventForm({ ...eventForm, start: event.target.value })} required />
                                </label>
                                <label className="timetable-search">
                                    <span>Fin</span>
                                    <input type="datetime-local" value={eventForm.end} onChange={(event) => setEventForm({ ...eventForm, end: event.target.value })} required />
                                </label>
                            </div>
                            <label className="timetable-search">
                                <span>Lieu</span>
                                <input value={eventForm.location} onChange={(event) => setEventForm({ ...eventForm, location: event.target.value })} />
                            </label>
                            <label className="timetable-search">
                                <span>Description</span>
                                <textarea value={eventForm.description} onChange={(event) => setEventForm({ ...eventForm, description: event.target.value })} rows={3} />
                            </label>
                            <div className="timetable-modal-footer">
                                <button type="button" className="timetable-button is-secondary" onClick={() => setEditorOpen(false)}>Annuler</button>
                                <button type="submit" className="timetable-button" disabled={savingEvent}>{savingEvent ? 'Enregistrement…' : 'Enregistrer'}</button>
                            </div>
                        </form>
                    </section>
                </div>
            )}

            {hiddenEventsOpen && (
                <div className="timetable-modal-backdrop" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setHiddenEventsOpen(false);
                }}>
                    <section className="timetable-modal timetable-hidden-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="timetable-hidden-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer les événements masqués" onClick={() => setHiddenEventsOpen(false)}>×</button>
                        <span className="timetable-eyebrow">Mode administrateur</span>
                        <h2 id="timetable-hidden-title">Événements masqués</h2>
                        <div className="timetable-hidden-list">
                            {hiddenEvents.map((event) => (
                                <div className="timetable-hidden-item" key={event.occurrenceId}>
                                    <span><strong>{event.course.code} · {event.title}</strong><small>{event.start.toLocaleDateString('fr-FR')} · {formatTime(event.start)}</small></span>
                                    <button type="button" className="timetable-button is-secondary" onClick={() => changeOverride('DELETE', 'unhide', event.occurrenceId)}>Réafficher</button>
                                </div>
                            ))}
                            {!hiddenEvents.length && <p>Aucun événement masqué.</p>}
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

            {selectedEvent && !editorOpen && (
                <div className="timetable-modal-backdrop" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setSelectedEvent(null);
                }}>
                    <section className="timetable-modal timetable-event-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="timetable-event-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer les détails" onClick={() => setSelectedEvent(null)}>×</button>
                        <span className="timetable-event-code" style={{ '--course-color': selectedEvent.course.color }}>{selectedEvent.course.code}</span>
                        <h2 id="timetable-event-title">{selectedEvent.course.name}</h2>
                        <p className="timetable-event-detail-title">{selectedEvent.title}</p>
                        {selectedEvent.isCancelled && <div className="timetable-cancelled-notice">Annulé</div>}
                        {selectedEvent.isOverridden && (
                            <div className="timetable-override-notice">
                                ⚠️ Cet événement a été modifié manuellement par rapport à l’EDT officiel.
                                <small>
                                    Horaire officiel : <s>{selectedEvent.originalEvent.start.toLocaleDateString('fr-FR')} · {formatTime(selectedEvent.originalEvent.start)} – {formatTime(selectedEvent.originalEvent.end)}</s>
                                    {selectedEvent.originalEvent.location && <> · <s>{selectedEvent.originalEvent.location}</s></>}
                                </small>
                            </div>
                        )}
                        {selectedEvent.isCustom && <div className="timetable-custom-notice"><i className="fas fa-screwdriver-wrench me-2" aria-hidden="true" /> Cet événement a été ajouté manuellement par un administrateur.</div>}
                        <p>{selectedEvent.start.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {formatTime(selectedEvent.start)} – {formatTime(selectedEvent.end)}</p>
                        {selectedEvent.location && <p><strong>Lieu :</strong> {selectedEvent.location}</p>}
                        {selectedEvent.description && <p className="timetable-event-description">{selectedEvent.description}</p>}
                        <div className="timetable-event-links">
                            {getVideoLink(selectedEvent) && <a className="timetable-button is-visio" style={{ '--course-color': selectedEvent.course.color }} href={getVideoLink(selectedEvent)} target="_blank" rel="noopener noreferrer">Rejoindre la visio ↗</a>}
                            {getResourceLink(selectedEvent) && <a className="timetable-button is-secondary" href={getResourceLink(selectedEvent)} target="_blank" rel="noopener noreferrer">Ressources du cours ↗</a>}
                        </div>
                        {isAdmin && (
                            <div className="timetable-admin-event-actions">
                                <button type="button" className="timetable-button" onClick={() => openEventEditor(selectedEvent)}>Modifier</button>
                                {selectedEvent.isCustom
                                    ? <button type="button" className="timetable-button is-danger" onClick={() => changeOverride('DELETE', 'delete-custom', selectedEvent.occurrenceId)}>Supprimer</button>
                                    : (
                                        <details className="timetable-event-action-menu">
                                            <summary className="timetable-button is-secondary">Actions <i className="fas fa-chevron-down" aria-hidden="true" /></summary>
                                            <div className="timetable-event-action-options">
                                                {selectedEvent.isOverridden && <button type="button" className="timetable-button is-secondary" onClick={() => changeOverride('DELETE', 'restore', selectedEvent.occurrenceId)}>Rétablir l’officiel</button>}
                                                <button type="button" className="timetable-button is-danger" onClick={() => changeOverride('POST', 'hide', selectedEvent.occurrenceId)}>Masquer l’événement</button>
                                                {selectedEvent.isCancelled
                                                    ? <button type="button" className="timetable-button is-secondary" onClick={() => changeOverride('DELETE', 'uncancel', selectedEvent.occurrenceId)}>Rétablir l’événement</button>
                                                    : <button type="button" className="timetable-button is-secondary" onClick={() => changeOverride('POST', 'cancel', selectedEvent.occurrenceId)}>Annuler l’événement</button>}
                                            </div>
                                        </details>
                                    )}
                            </div>
                        )}
                        <small className="timetable-last-synced">
                            Dernière synchronisation : {lastSyncedAt ? lastSyncedAt.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'en cours'}
                        </small>
                    </section>
                </div>
            )}
        </main>
    );
}
