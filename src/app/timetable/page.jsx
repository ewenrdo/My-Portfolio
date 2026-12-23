'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import courses from '../../assets/courses.json';
import {
    DEFAULT_ACTIVE_GROUPS,
    FUSION_ICS_SOURCE,
    MATH_GROUP_SOURCES,
    getDefaultActiveGroups,
    mergeEvents,
    parseActiveGroups,
    parseIcs,
} from '../../lib/timetable';

const STORAGE_KEY = 'timetable-config';
const ADMIN_STORAGE_KEY = 'timetable-admin-session';
const PWA_INSTALL_DISMISSED_KEY = 'pwa-install-dismissed';
const PWA_INSTALL_DISMISSAL_DURATION = 7 * 24 * 60 * 60 * 1000;
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const START_HOUR = 8;
const END_HOUR = 18;
const TRACKS = ['CRYPTO', 'DATA', 'LIBRE'];
const SELECTABLE_COURSES = courses.filter((course) => !course.alwaysDisplayed);
const MI_GROUPS = {
    ...DEFAULT_ACTIVE_GROUPS,
    ST6: [1, 3],
};

function getPwaInstallDismissalExpiry() {
    try {
        return Number(localStorage.getItem(PWA_INSTALL_DISMISSED_KEY)) || 0;
    } catch {
        return 0;
    }
}

function savePwaInstallDismissal() {
    try {
        localStorage.setItem(PWA_INSTALL_DISMISSED_KEY, String(Date.now() + PWA_INSTALL_DISMISSAL_DURATION));
        return true;
    } catch {
        return false;
    }
}

function getTrackCourses(track) {
    if (track === 'CRYPTO') return ['PR6', 'CR6', 'SI6', 'AC6', 'LO6'];
    if (track === 'DATA') return ['BD6', 'LO6', 'OP6', 'ST6'];
    return ['GAS6', 'AC6', 'LO6'];
}

function getCourseSection(course) {
    const category = String(course.category || '').toLocaleLowerCase('fr');
    if (category.includes('math')) return 'math';
    if (category.includes('info')) return 'info';
    return 'other';
}

function formatActiveGroups(activeGroups, activeCodes) {
    return activeCodes
        .filter((code) => MATH_GROUP_SOURCES[code])
        .map((code) => `${code}:${(activeGroups[code] || []).join('|')}`)
        .join(',');
}

function getGroupableCourses(activeCodes) {
    return activeCodes
        .filter((code) => MATH_GROUP_SOURCES[code])
        .map((code) => courses.find((course) => course.code === code))
        .filter(Boolean);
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
    const [activeGroups, setActiveGroups] = useState(() => getDefaultActiveGroups());
    const [events, setEvents] = useState([]);
    const [lastSyncedAt, setLastSyncedAt] = useState(null);
    const [weekStart, setWeekStart] = useState(() => new Date(2026, 8, 7));
    const [selectedDay, setSelectedDay] = useState(0);
    const [modalOpen, setModalOpen] = useState(false);
    const [setupStep, setSetupStep] = useState(1);
    const [preview, setPreview] = useState(false);
    const [initialized, setInitialized] = useState(false);
    const [shareUrl, setShareUrl] = useState('');
    const [calendarUrl, setCalendarUrl] = useState('');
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
    const [proposalOpen, setProposalOpen] = useState(false);
    const [proposalStep, setProposalStep] = useState('form');
    const [proposalForm, setProposalForm] = useState({
        type: 'custom',
        targetEventId: '',
        email: '',
        courseCode: 'DLMI',
        title: '',
        start: '',
        end: '',
        location: '',
        description: '',
        note: '',
        website: '',
    });
    const [proposalCode, setProposalCode] = useState('');
    const [proposalDraftToken, setProposalDraftToken] = useState('');
    const [proposalError, setProposalError] = useState('');
    const [proposalBusy, setProposalBusy] = useState(false);
    const [pendingProposals, setPendingProposals] = useState([]);
    const [pendingProposalsOpen, setPendingProposalsOpen] = useState(false);
    const [reviewingProposalId, setReviewingProposalId] = useState('');
    const [editorOpen, setEditorOpen] = useState(false);
    const [editingEvent, setEditingEvent] = useState(null);
    const [eventForm, setEventForm] = useState({ courseCode: 'DLMI', title: '', start: '', end: '', location: '', description: '' });
    const [hiddenEventsOpen, setHiddenEventsOpen] = useState(false);
    const [savingEvent, setSavingEvent] = useState(false);
    const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
    const [pwaInstallMode, setPwaInstallMode] = useState(null);
    const dialogRef = useRef(null);
    const focusReturnRef = useRef(null);
    const hasOtherDialogOpen = modalOpen || shareOpen || Boolean(selectedEvent) || adminOpen || editorOpen || hiddenEventsOpen || proposalOpen || pendingProposalsOpen;

    useEffect(() => {
        const media = window.matchMedia('(max-width: 700px)');
        const updateViewport = () => setIsMobile(media.matches);
        updateViewport();
        media.addEventListener('change', updateViewport);
        return () => media.removeEventListener('change', updateViewport);
    }, []);

    useEffect(() => {
        const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
        const isDismissed = getPwaInstallDismissalExpiry() > Date.now();
        const userAgent = window.navigator.userAgent;
        const isIos = /iPad|iPhone|iPod/.test(userAgent)
            || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
        const isSafari = /Safari/.test(userAgent) && !/(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo)/.test(userAgent);

        if (!isStandalone && !isDismissed && isIos && isSafari) {
            setPwaInstallMode('ios');
        }

        function handleBeforeInstallPrompt(event) {
            event.preventDefault();
            if (isStandalone || getPwaInstallDismissalExpiry() > Date.now()) return;
            setDeferredInstallPrompt(event);
            setPwaInstallMode('native');
        }

        function handleAppInstalled() {
            setDeferredInstallPrompt(null);
            setPwaInstallMode(null);
        }

        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        window.addEventListener('appinstalled', handleAppInstalled);
        return () => {
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
            window.removeEventListener('appinstalled', handleAppInstalled);
        };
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
        const dialogIsOpen = hasOtherDialogOpen || Boolean(pwaInstallMode);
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
                setProposalOpen(false);
                setPendingProposalsOpen(false);
                if (!hasOtherDialogOpen && pwaInstallMode) dismissPwaInstall();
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
    }, [hasOtherDialogOpen, pwaInstallMode]);

    useEffect(() => {
        if (!isAdmin || !adminToken) {
            setPendingProposals([]);
            return undefined;
        }
        let cancelled = false;
        fetch('/api/proposals', { headers: { Authorization: 'Bearer ' + adminToken }, cache: 'no-store' })
            .then(async (response) => {
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Propositions indisponibles.');
                if (!cancelled) setPendingProposals(data);
            })
            .catch((error) => {
                if (!cancelled) setNotice(error.message || 'Propositions indisponibles.');
            });
        return () => { cancelled = true; };
    }, [isAdmin, adminToken]);

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const sharedCourses = params.get('courses');
        const sharedTrack = params.get('track')?.toUpperCase();
        const sharedGroups = params.get('groups');
        if (sharedCourses !== null || sharedTrack) {
            const sharedCodes = (sharedCourses || '').split(',').filter((code) => SELECTABLE_COURSES.some((course) => course.code === code));
            setTrack(TRACKS.includes(sharedTrack) ? sharedTrack : 'LIBRE');
            setActiveCodes(sharedCodes);
            setActiveGroups(parseActiveGroups(sharedGroups));
            setPreview(true);
        } else {
            try {
                const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
                if (saved && TRACKS.includes(saved.track) && Array.isArray(saved.courses)) {
                    setTrack(saved.track);
                    setActiveCodes(saved.courses.filter((code) => SELECTABLE_COURSES.some((course) => course.code === code)));
                    setActiveGroups(parseActiveGroups(saved.groups));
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
        const includeLo6Group2 = activeCodes.includes('LO6') && activeGroups.LO6?.includes(2);
        const sourceRequests = [
            {
                url: FUSION_ICS_SOURCE,
                options: {
                    excludeCourseCodes: [
                        ...Object.keys(MATH_GROUP_SOURCES).filter((code) => code !== 'LO6'),
                        ...(includeLo6Group2 ? [] : ['LO6']),
                    ],
                    courseGroups: includeLo6Group2 ? { LO6: 2 } : {},
                },
            },
            ...activeCodes.flatMap((code) => Object.entries(MATH_GROUP_SOURCES[code] || {})
                .filter(([group]) => activeGroups[code]?.includes(Number(group)))
                .filter(([, url]) => Boolean(url))
                .map(([group, url]) => ({ url, options: { courseCode: code, courseGroup: Number(group) } }))),
        ];
        const calendarRequest = Promise.all(sourceRequests.map(async ({ url, options }) => {
            const response = await fetch(`/api/ics?url=${encodeURIComponent(url)}`);
            if (!response.ok) throw new Error('Impossible de charger le calendrier');
            return parseIcs(await response.text(), courses, options);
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
    }, [initialized, activeCodes, activeGroups]);


    const { events: weekEvents, hiddenEvents } = useMemo(
        () => mergeEvents(events, overrides, weekStart, activeCodes, courses, activeGroups),
        [events, overrides, weekStart, activeCodes, activeGroups],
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
    const groupableCourses = getGroupableCourses(activeCodes);
    const setupTotalSteps = 1 + groupableCourses.length;
    useEffect(() => {
        if (modalOpen && setupStep > setupTotalSteps) setSetupStep(setupTotalSteps);
    }, [modalOpen, setupStep, setupTotalSteps]);

    function selectTrack(nextTrack) {
        setTrack(nextTrack);
        setActiveCodes(getTrackCourses(nextTrack));
        setActiveGroups(getDefaultActiveGroups());
    }

    function toggleCourse(code) {
        setActiveCodes((current) => current.includes(code) ? current.filter((item) => item !== code) : [...current, code]);
    }

    function toggleGroup(code, group) {
        setActiveGroups((current) => {
            const selected = current[code] || [];
            return {
                ...current,
                [code]: selected.includes(group)
                    ? selected.filter((item) => item !== group)
                    : [...selected, group].sort((first, second) => first - second),
            };
        });
    }

    function openEventDetails(event) {
        focusReturnRef.current = document.activeElement;
        setSelectedEvent(event);
    }

    function openProposalForm(event = null) {
        if (!event) focusReturnRef.current = document.activeElement;
        setProposalForm({
            type: event ? 'modify' : 'custom',
            targetEventId: event?.occurrenceId || '',
            email: '',
            courseCode: event?.course.code || 'DLMI',
            title: event?.title || '',
            start: event ? toLocalDateTime(event.start) : '',
            end: event ? toLocalDateTime(event.end) : '',
            location: event?.location || '',
            description: event?.description || '',
            note: '',
            website: '',
        });
        setProposalCode('');
        setProposalDraftToken('');
        setProposalError('');
        setProposalStep('form');
        setSelectedEvent(null);
        setProposalOpen(true);
    }

    async function requestProposalVerification(event) {
        event.preventDefault();
        setProposalBusy(true);
        setProposalError('');
        try {
            const response = await fetch('/api/proposals/request', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(proposalForm),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Impossible d’envoyer la demande.');
            if (!data.draftToken) {
                setProposalStep('complete');
                return;
            }
            setProposalDraftToken(data.draftToken);
            setProposalStep('verify');
        } catch (error) {
            setProposalError(error.message || 'Impossible d’envoyer la demande.');
        } finally {
            setProposalBusy(false);
        }
    }

    async function verifyProposalCode(event) {
        event.preventDefault();
        setProposalBusy(true);
        setProposalError('');
        try {
            const response = await fetch('/api/proposals/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ draftToken: proposalDraftToken, code: proposalCode }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Code de confirmation invalide.');
            setProposalStep('complete');
        } catch (error) {
            setProposalError(error.message || 'Code de confirmation invalide.');
        } finally {
            setProposalBusy(false);
        }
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

    async function reviewProposal(id, action) {
        setReviewingProposalId(id);
        setNotice('');
        try {
            const response = await fetch('/api/proposals/review', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + adminToken,
                },
                body: JSON.stringify({ id, action }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Impossible de traiter la proposition.');
            setPendingProposals(data.pending);
            setOverrides(data.overrides);
        } catch (error) {
            setNotice(error.message || 'Impossible de traiter la proposition.');
        } finally {
            setReviewingProposalId('');
        }
    }

    function logoutAdmin() {
        sessionStorage.removeItem(ADMIN_STORAGE_KEY);
        setAdminToken('');
        setAdminSecret('');
        setIsAdmin(false);
    }

    function saveConfiguration() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ track, courses: activeCodes, groups: activeGroups }));
        setModalOpen(false);
        setSetupStep(1);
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
        url.searchParams.set('groups', formatActiveGroups(activeGroups, activeCodes));
        const calendar = new URL('/api/calendar.ics', window.location.origin);
        calendar.searchParams.set('courses', activeCodes.join(','));
        calendar.searchParams.set('groups', formatActiveGroups(activeGroups, activeCodes));
        setShareUrl(url.toString());
        setCalendarUrl(calendar.toString());
        setShareOpen(true);
        setCopyStatus('Copie du lien…');
        copyShareLink(url.toString());
    }

    async function copyCalendarLink() {
        await copyShareLink(calendarUrl);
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

    function dismissPwaInstall() {
        const dismissalSaved = savePwaInstallDismissal();
        setPwaInstallMode(null);
        setDeferredInstallPrompt(null);
        if (!dismissalSaved) setNotice('Impossible de mémoriser le refus de l’installation sur cet appareil.');
    }

    async function installPwa() {
        if (!deferredInstallPrompt) return;
        const installPrompt = deferredInstallPrompt;
        setDeferredInstallPrompt(null);
        setPwaInstallMode(null);
        try {
            await installPrompt.prompt();
            const choice = await installPrompt.userChoice;
            if (choice.outcome === 'dismissed' && !savePwaInstallDismissal()) {
                setNotice('Impossible de mémoriser le refus de l’installation sur cet appareil.');
            }
        } catch {
            setNotice('Impossible de lancer l’installation de l’application.');
        }
    }

    return (
        <main className="timetable-page">
            <header className="timetable-toolbar">
                <div className="timetable-brand">
                    <div>
                        <span className="timetable-eyebrow">Semestre 6 · {track}</span>
                        <h1>Emploi du temps DLMI — Université Paris Cité</h1>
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
                        setSetupStep(1);
                        setModalOpen(true);
                    }}>
                        <i className="fas fa-cog" aria-hidden="true" />
                    </button>
                    {isAdmin && <button type="button" className="timetable-button" onClick={() => openEventEditor()}>+ Ajouter</button>}
                    {!isAdmin && (
                        <button
                            type="button"
                            className="timetable-button is-secondary timetable-mobile-icon-button timetable-propose-button"
                            aria-label="Proposer un événement"
                            title="Proposer un événement"
                            onClick={() => openProposalForm()}
                        >
                            <i className="fas fa-calendar-plus me-2" aria-hidden="true" />
                            <span>Proposer un événement</span>
                        </button>
                    )}
                    <button
                        type="button"
                        className="timetable-button timetable-share-button timetable-mobile-icon-button"
                        aria-label="Partager mon emploi du temps"
                        title="Partager mon emploi du temps"
                        onClick={makeShareLink}
                    >
                        <i className="fas fa-share-nodes" aria-hidden="true" />
                        <span>Partager</span>
                    </button>
                </div>
            </header>
            {isAdmin && (
                <div className="timetable-admin-banner" role="status">
                    <strong>Mode Admin actif</strong>
                    <button type="button" className="timetable-button is-secondary" onClick={(event) => {
                        focusReturnRef.current = event.currentTarget;
                        setPendingProposalsOpen(true);
                    }}>Propositions ({pendingProposals.length})</button>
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
            <footer className="timetable-seo-footer">
                <p>
                    Cet emploi du temps présente les cours de la Double Licence Mathématiques et Informatique (DLMI) de l’Université Paris Cité.
                    <br/>
                    Sources : <a href="https://edt.math.univ-paris-diderot.fr/">EDT officiel de l’université</a>.<br/>
                    Non affilié ni approuvé par l’Université Paris Cité. Pour toute question, contactez <a href="mailto:contact@ewenrdo.fr">contact@ewenrdo.fr</a>
                </p>
            </footer>

            {modalOpen && (
                <div className="timetable-modal-backdrop" role="presentation">
                    <section className="timetable-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="timetable-modal-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer la configuration" onClick={() => setModalOpen(false)}>×</button>
                        <span className="timetable-eyebrow">Personnalisation</span>
                        <h2 id="timetable-modal-title">Configurez votre emploi du temps</h2>
                        <p>
                            Étape {setupStep} sur {setupTotalSteps} ·
                            {setupStep === 1
                                ? ' Parcours et matières'
                                : ` Groupe de TD — ${groupableCourses[setupStep - 2]?.name || ''}`}
                        </p>
                        <div className="timetable-setup-progress" role="progressbar" aria-label={`Étape ${setupStep} sur ${setupTotalSteps}`} aria-valuemin="1" aria-valuemax={setupTotalSteps} aria-valuenow={setupStep}>
                            <span style={{ width: `${(setupStep / setupTotalSteps) * 100}%` }} />
                        </div>
                        {setupStep === 1 ? (
                            <>
                                <div className="timetable-track-options" role="group" aria-label="Parcours">
                                    {TRACKS.map((item) => <button type="button" className={track === item ? 'is-selected' : ''} aria-pressed={track === item} key={item} onClick={() => selectTrack(item)}>{item}</button>)}
                                </div>
                                <label className="timetable-search">
                                    <span>Rechercher une matière</span>
                                    <input type="search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Nom ou code matière" />
                                </label>
                                <div className="timetable-course-options">
                                    {[
                                        ['math', 'Mathématiques'],
                                        ['info', 'Informatique'],
                                        ['other', 'Autres'],
                                    ].map(([section, label]) => {
                                        const sectionCourses = SELECTABLE_COURSES.filter((course) =>
                                            getCourseSection(course) === section
                                            && `${course.name} ${course.code}`.toLocaleLowerCase('fr').includes(searchTerm.trim().toLocaleLowerCase('fr'))
                                        );
                                        if (!sectionCourses.length) return null;
                                        return (
                                            <section className="timetable-course-section" key={section}>
                                                <h3>{label}</h3>
                                                <div className="timetable-course-section-options">
                                                    {sectionCourses.map((course) => (
                                                        <label key={course.code}>
                                                            <input type="checkbox" checked={activeCodes.includes(course.code)} onChange={() => toggleCourse(course.code)} />
                                                            <span className="timetable-course-dot" style={{ '--course-color': course.color }} />
                                                            <span className="timetable-course-label"><strong>{course.name}</strong><small>{course.code}</small></span>
                                                        </label>
                                                    ))}
                                                </div>
                                            </section>
                                        );
                                    })}
                                    {!SELECTABLE_COURSES.some((course) => `${course.name} ${course.code}`.toLocaleLowerCase('fr').includes(searchTerm.trim().toLocaleLowerCase('fr'))) && <p className="timetable-no-results">Aucune matière trouvée.</p>}
                                </div>
                            </>
                        ) : (
                            <div className="timetable-group-options">
                                {groupableCourses[setupStep - 2] && (() => {
                                    const course = groupableCourses[setupStep - 2];
                                    const groups = MATH_GROUP_SOURCES[course.code];
                                    return (
                                        <section className="timetable-group-course">
                                            <h3><span className="timetable-course-dot" style={{ '--course-color': course.color }} />{course.name}</h3>
                                            <div className="timetable-group-choices" role="group" aria-label={`Groupes de TD pour ${course.name}`}>
                                                {Object.keys(groups).map((group) => {
                                                    const number = Number(group);
                                                    const isMiGroup = MI_GROUPS[course.code]?.includes(number);
                                                    return (
                                                        <label key={group}>
                                                            <input type="checkbox" checked={(activeGroups[course.code] || []).includes(number)} onChange={() => toggleGroup(course.code, number)} />
                                                            <span>Groupe {group}{isMiGroup ? ' (MI)' : ''}</span>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        </section>
                                    );
                                })()}
                                {!groupableCourses.length && <p>Aucune matière avec groupe sélectionnée.</p>}
                            </div>
                        )}
                        <div className="timetable-modal-footer">
                            {setupStep === 1 ? (
                                <>
                                    <button type="button" className="timetable-button is-secondary" onClick={() => setModalOpen(false)}>Annuler</button>
                                    {groupableCourses.length
                                        ? <button type="button" className="timetable-button" onClick={() => setSetupStep(2)}>Suivant</button>
                                        : <button type="button" className="timetable-button" onClick={saveConfiguration}>Valider</button>}
                                </>
                            ) : (
                                <>
                                    <button type="button" className="timetable-button is-secondary" onClick={() => setSetupStep((current) => current > 2 ? current - 1 : 1)}>Précédent</button>
                                    {setupStep < setupTotalSteps
                                        ? <button type="button" className="timetable-button" onClick={() => setSetupStep((current) => current + 1)}>Suivant</button>
                                        : <button type="button" className="timetable-button" onClick={saveConfiguration}>Valider</button>}
                                </>
                            )}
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

            {proposalOpen && (
                <div className="timetable-modal-backdrop" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setProposalOpen(false);
                }}>
                    <section className="timetable-modal timetable-proposal-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="timetable-proposal-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer la proposition" onClick={() => setProposalOpen(false)}>×</button>
                        <span className="timetable-eyebrow">{proposalStep === 'form' ? 'Proposition étudiante · Étape 1 sur 2' : 'Vérification du courriel · Étape 2 sur 2'}</span>
                        <h2 id="timetable-proposal-title">{proposalStep === 'complete' ? 'Proposition envoyée' : proposalStep === 'verify' ? 'Confirmez votre adresse' : 'Proposer un événement'}</h2>
                        {proposalStep === 'form' && (
                            <>
                                <p>Votre proposition ne sera publiée qu’après vérification de votre adresse et validation par un administrateur.</p>
                                <form onSubmit={requestProposalVerification}>
                                    <label className="timetable-search">
                                        <span>Courriel étudiant</span>
                                        <input type="email" autoComplete="email" value={proposalForm.email} onChange={(event) => setProposalForm({ ...proposalForm, email: event.target.value })} placeholder="prenom.nom@etu.u-paris.fr" required />
                                    </label>
                                    <label className="timetable-search">
                                        <span>Matière</span>
                                        <select value={proposalForm.courseCode} onChange={(event) => setProposalForm({ ...proposalForm, courseCode: event.target.value })}>
                                            {courses.map((course) => <option value={course.code} key={course.code}>{course.code} · {course.name}</option>)}
                                        </select>
                                    </label>
                                    <label className="timetable-search">
                                        <span>Titre</span>
                                        <input value={proposalForm.title} onChange={(event) => setProposalForm({ ...proposalForm, title: event.target.value })} minLength={3} maxLength={120} required />
                                    </label>
                                    <div className="timetable-form-row">
                                        <label className="timetable-search">
                                            <span>Début</span>
                                            <input type="datetime-local" value={proposalForm.start} onChange={(event) => setProposalForm({ ...proposalForm, start: event.target.value })} required />
                                        </label>
                                        <label className="timetable-search">
                                            <span>Fin</span>
                                            <input type="datetime-local" value={proposalForm.end} onChange={(event) => setProposalForm({ ...proposalForm, end: event.target.value })} required />
                                        </label>
                                    </div>
                                    <label className="timetable-search">
                                        <span>Lieu</span>
                                        <input value={proposalForm.location} onChange={(event) => setProposalForm({ ...proposalForm, location: event.target.value })} maxLength={120} />
                                    </label>
                                    <label className="timetable-search">
                                        <span>Description</span>
                                        <textarea value={proposalForm.description} onChange={(event) => setProposalForm({ ...proposalForm, description: event.target.value })} rows={2} maxLength={500} />
                                    </label>
                                    <label className="timetable-search">
                                        <span>Note pour l’administrateur (facultatif)</span>
                                        <textarea value={proposalForm.note} onChange={(event) => setProposalForm({ ...proposalForm, note: event.target.value })} rows={2} maxLength={300} />
                                    </label>
                                    <label className="timetable-proposal-honeypot" aria-hidden="true">
                                        <span>Site web</span>
                                        <input tabIndex={-1} autoComplete="off" name="website" value={proposalForm.website} onChange={(event) => setProposalForm({ ...proposalForm, website: event.target.value })} />
                                    </label>
                                    {proposalError && <p className="timetable-form-error" role="alert">{proposalError}</p>}
                                    <div className="timetable-modal-footer">
                                        <button type="button" className="timetable-button is-secondary" onClick={() => setProposalOpen(false)}>Annuler</button>
                                        <button type="submit" className="timetable-button" disabled={proposalBusy}>{proposalBusy ? 'Envoi…' : 'Recevoir un code'}</button>
                                    </div>
                                </form>
                            </>
                        )}
                        {proposalStep === 'verify' && (
                            <>
                                <p>Un code à 6 chiffres a été envoyé à <strong>{proposalForm.email}</strong>. Il expire dans 15 minutes.</p>
                                <form onSubmit={verifyProposalCode}>
                                    <label className="timetable-search">
                                        <span>Code de confirmation</span>
                                        <input autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={proposalCode} onChange={(event) => setProposalCode(event.target.value)} required />
                                    </label>
                                    {proposalError && <p className="timetable-form-error" role="alert">{proposalError}</p>}
                                    <div className="timetable-modal-footer">
                                        <button type="button" className="timetable-button is-secondary" onClick={() => setProposalOpen(false)}>Annuler</button>
                                        <button type="submit" className="timetable-button" disabled={proposalBusy}>{proposalBusy ? 'Vérification…' : 'Confirmer'}</button>
                                    </div>
                                </form>
                            </>
                        )}
                        {proposalStep === 'complete' && (
                            <>
                                <p role="status">Votre adresse est confirmée. Un administrateur examinera votre proposition avant toute publication.</p>
                                <div className="timetable-modal-footer">
                                    <button type="button" className="timetable-button" onClick={() => setProposalOpen(false)}>Fermer</button>
                                </div>
                            </>
                        )}
                    </section>
                </div>
            )}

            {pendingProposalsOpen && (
                <div className="timetable-modal-backdrop" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setPendingProposalsOpen(false);
                }}>
                    <section className="timetable-modal timetable-proposal-review-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="timetable-proposals-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer les propositions" onClick={() => setPendingProposalsOpen(false)}>×</button>
                        <span className="timetable-eyebrow">Mode administrateur</span>
                        <h2 id="timetable-proposals-title">Propositions ({pendingProposals.length})</h2>
                        <div className="timetable-proposal-list">
                            {pendingProposals.map((proposal) => (
                                <article className="timetable-proposal-item" key={proposal.id}>
                                    <div>
                                        <strong>{proposal.courseCode} · {proposal.title}</strong>
                                        <span>{new Date(proposal.start).toLocaleDateString('fr-FR')} · {formatTime(new Date(proposal.start))} – {formatTime(new Date(proposal.end))}</span>
                                        <span>{proposal.location || 'Lieu non précisé'} · {proposal.email}</span>
                                        {proposal.note && <p>{proposal.note}</p>}
                                    </div>
                                    <div className="timetable-proposal-review-actions">
                                        <button type="button" className="timetable-button" disabled={Boolean(reviewingProposalId)} onClick={() => reviewProposal(proposal.id, 'approve')}>{reviewingProposalId === proposal.id ? '…' : 'Valider'}</button>
                                        <button type="button" className="timetable-button is-secondary" disabled={Boolean(reviewingProposalId)} onClick={() => reviewProposal(proposal.id, 'reject')}>Refuser</button>
                                    </div>
                                </article>
                            ))}
                            {!pendingProposals.length && <p>Aucune proposition en attente.</p>}
                        </div>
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
                        <p role="status">{copyStatus || 'Partagez ou abonnez-vous à votre emploi du temps.'}</p>
                        <div className="timetable-share-content">
                            <div className="timetable-share-section">
                                <h3>Lien de partage web</h3>
                                <label className="timetable-share-field" htmlFor="timetable-share-url">À envoyer à vos camarades</label>
                                <input id="timetable-share-url" className="timetable-share-input" readOnly value={shareUrl} onFocus={(event) => event.target.select()} onClick={(event) => event.target.select()} />
                                <button type="button" className="timetable-button is-secondary" onClick={() => copyShareLink(shareUrl)}>Copier le lien web</button>
                            </div>
                            <div className="timetable-share-section">
                                <h3>Abonnement calendrier (.ics)</h3>
                                <label className="timetable-share-field" htmlFor="timetable-calendar-url">Lien avec vos matières sélectionnées</label>
                                <input id="timetable-calendar-url" className="timetable-share-input" readOnly value={calendarUrl} onFocus={(event) => event.target.select()} onClick={(event) => event.target.select()} />
                                <div className="timetable-share-actions">
                                    <button type="button" className="timetable-button is-secondary" onClick={copyCalendarLink}>Copier le lien .ics</button>
                                    <a className="timetable-button" href={calendarUrl.replace(/^https?:/, 'webcal:')}>Suivre avec webcal</a>
                                </div>
                                <ul className="timetable-calendar-instructions">
                                    <li><strong>Google Calendar :</strong> Paramètres → Ajouter un agenda → À partir de l’URL.</li>
                                    <li><strong>Proton Calendar :</strong> Paramètres → Calendriers → S’abonner à partir d’une URL.</li>
                                    <li><strong>Apple (iOS/macOS) :</strong> ajoutez un calendrier abonné et collez le lien .ics, ou utilisez le lien webcal.</li>
                                </ul>
                                <p className="timetable-calendar-note">Les événements annulés sont exclus de cet abonnement.</p>
                            </div>
                        </div>
                        <div className="timetable-modal-footer">
                            <button type="button" className="timetable-button is-secondary" onClick={() => setShareOpen(false)}>Fermer</button>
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
                        {selectedEvent.isOverridden && (
                            <div className="timetable-override-notice">
                                <i className="fas fa-exclamation-triangle me-2" aria-hidden="true" /> Cet événement a été modifié manuellement par rapport à l’EDT officiel.
                                <small>
                                    Horaire officiel : <s>{selectedEvent.originalEvent.start.toLocaleDateString('fr-FR')} · {formatTime(selectedEvent.originalEvent.start)} – {formatTime(selectedEvent.originalEvent.end)}</s>
                                    {selectedEvent.originalEvent.location && <> · <s>{selectedEvent.originalEvent.location}</s></>}
                                </small>
                            </div>
                        )}
                        {selectedEvent.isCancelled && <div className="timetable-cancelled-notice"><i className="fas fa-times me-2" aria-hidden="true" /> Cet événement a été annulé par un administrateur.</div>}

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
                        {!isAdmin && <button type="button" className="timetable-proposal-link" onClick={() => openProposalForm(selectedEvent)}>Signaler une erreur ou proposer une modification</button>}
                        <small className="timetable-last-synced">
                            Dernière synchronisation : {lastSyncedAt ? lastSyncedAt.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'en cours'}
                        </small>
                    </section>
                </div>
            )}
            {pwaInstallMode && !hasOtherDialogOpen && (
                <div className="timetable-modal-backdrop" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) dismissPwaInstall();
                }}>
                    <section className="timetable-modal timetable-pwa-install-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="timetable-pwa-install-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer la proposition d’installation" onClick={dismissPwaInstall}>×</button>
                        <span className="timetable-eyebrow">Application installable</span>
                        <h2 id="timetable-pwa-install-title">Installer l'EDT</h2>
                        {pwaInstallMode === 'ios' ? (
                            <p><i>Astuce :</i> Appuie sur <strong>Partager</strong> puis <strong>Sur l’écran d’accueil</strong> pour utiliser l'emploi du temps comme une application.</p>
                        ) : (
                            <p><i>Astuce :</i> Ajoutez l’emploi du temps DLMI à votre écran d’accueil pour y accéder facilement.</p>
                        )}
                        <div className="timetable-modal-footer">
                            <button type="button" className="timetable-button is-secondary" onClick={dismissPwaInstall}>Plus tard</button>
                            {pwaInstallMode === 'native' && <button type="button" className="timetable-button timetable-pwa-install-button" onClick={installPwa}>Installer</button>}
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}
