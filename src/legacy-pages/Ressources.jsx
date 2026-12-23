'use client';

import React, { useEffect, useMemo, useState } from 'react';
import DockNav from '../assets/components/DockNav';
import ResourceViewerModal from '../assets/components/ResourceViewerModal';
import WarningModal from '../assets/components/WarningModal';
import AventPromoModal from '../assets/components/AventPromoModal';

const AVENT_PROMO_STORAGE_KEY = 'avent_maths_promo_last_seen';

function getTodayStorageStamp() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}
const EMPTY_TREE = [];

function isFolderNode(node) {
    return Boolean(node && Array.isArray(node.children));
}

function isFileNode(node) {
    return Boolean(node && node.path && !Array.isArray(node.children));
}

function isAventPromoPeriod(date = new Date()) {
    const start = new Date(2026, 10, 25, 0, 0, 0);   // 25 nov. 2026 à 00:00:00 (heure locale)
    const end = new Date(2026, 11, 25, 23, 59, 59);   // 25 déc. 2026 à 23:59:59 (heure locale)
    return date >= start && date <= end;
}

function findNodeBySlug(nodes, slug, path = []) {
    for (const node of nodes) {
        if (node.slug === slug) {
            return {
                node,
                path: [...path, node]
            };
        }

        if (node.children && Array.isArray(node.children)) {
            const found = findNodeBySlug(
                node.children,
                slug,
                [...path, node]
            );

            if (found) return found;
        }
    }

    return null;
}

function searchFiles(nodes, term) {
    let results = [];

    nodes.forEach((node) => {
        const isFile = isFileNode(node);

        if (isFile) {
            const label = node.title || node.name || '';

            if (
                label
                    .toLowerCase()
                    .includes(term.toLowerCase())
            ) {
                results.push(node);
            }
        }

        if (node.children && Array.isArray(node.children)) {
            results = results.concat(
                searchFiles(node.children, term)
            );
        }
    });

    return results;
}

export default function Ressources() {
    const [rootTree, setRootTree] = useState([]);
    const [notesTree, setNotesTree] = useState([]);

    const [resourceMode, setResourceMode] = useState('university');

    const [pathStack, setPathStack] = useState([]);

    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState('');

    const [dataSource, setDataSource] = useState('mock');

    const [navDirection, setNavDirection] = useState('forward');
    const [transitionKey, setTransitionKey] = useState(0);

    const [selectedItem, setSelectedItem] = useState(null);
    const [warningItem, setWarningItem] = useState(null);

    // Pagination

    const [searchQuery, setSearchQuery] = useState('');
    const [currentPage, setCurrentPage] = useState(1);

    const itemsPerPage = 10;

    // Formulaire de proposition

    const [isSuggesting, setIsSuggesting] = useState(false);

    const [suggestionForm, setSuggestionForm] = useState({
        firstname: '',
        lastname: '',
        contact: '',
        resourceLink: '',
        consent: false
    });

    const [formStatus, setFormStatus] = useState({
        loading: false,
        error: '',
        success: false
    });

    const contributeUrl =
        'https://github.com/ewenrdo/dl-mathinfo-vault#contribuer';

    const today = new Date();
    const isBirthday =
        today.getMonth() === 8 && today.getDate() === 14;
    const birthdayAge = today.getFullYear() - 2006;

    // Chargement des fichiers JSON

    useEffect(() => {
        const loadTree = async (url, setter) => {
            try {
                const response = await fetch(
                    `${url}?v=${Date.now()}`
                );

                if (!response.ok) {
                    throw new Error(
                        `Impossible de charger ${url}`
                    );
                }

                const data = await response.json();

                setter(
                    Array.isArray(data)
                        ? data
                        : EMPTY_TREE
                );
            } catch (error) {
                console.error(error);
                setter(EMPTY_TREE);
            }
        };

        setIsLoading(true);
        setLoadError('');

        Promise.all([
            loadTree(
                '/resources/ressources.json',
                setRootTree
            ),
            loadTree(
                '/resources/ressources-notes.json',
                setNotesTree
            )
        ])
            .catch(() => {
                setLoadError(
                    'Certaines données sont indisponibles.'
                );
            })
            .finally(() => {
                setIsLoading(false);
                setDataSource('json');
            });
    }, []);

    // Gestion du calendrier de l'avent
    const [isAventPromoOpen, setIsAventPromoOpen] = useState(false);

    // Affichage max 1 fois par jour
    /*useEffect(() => {
        const now = new Date();
        if (!isAventPromoPeriod(now)) return;

        try {
            const todayStamp = getTodayStorageStamp();
            const lastSeen = localStorage.getItem(AVENT_PROMO_STORAGE_KEY);

            if (lastSeen !== todayStamp) {
                setIsAventPromoOpen(true);
                localStorage.setItem(AVENT_PROMO_STORAGE_KEY, todayStamp);
            }
        } catch {
            // Ignore si localStorage est bloqué
        }
    }, []);*/

    function handleOpenAventCalendar() {
        setIsAventPromoOpen(false);
        window.location.assign('/advent'); 
    }

    // Gestion du mode actif (université ou notes)
    const activeTree =
        resourceMode === 'university'
            ? rootTree
            : notesTree;

    // Interprétation des paramètres d'URL pour la navigation directe vers un fichier ou un dossier spécifique

    useEffect(() => {
        if (isLoading) return;

        const params = new URLSearchParams(
            window.location.search
        );

        const slugParam = params.get('slug');
        const modeParam = params.get('mode');

        if (
            modeParam === 'notes' ||
            modeParam === 'university'
        ) {
            setResourceMode(modeParam);
        }

        if (!slugParam) return;

        const tree =
            modeParam === 'notes'
                ? notesTree
                : modeParam === 'university'
                    ? rootTree
                    : activeTree;

        if (!tree || tree.length === 0) return;

        const found = findNodeBySlug(
            tree,
            slugParam
        );

        if (!found) return;

        const parentFolders = found.path.filter(
            (node) =>
                isFolderNode(node) &&
                node.slug !== slugParam
        );

        if (isFileNode(found.node)) {
            setPathStack(parentFolders);
            setSelectedItem(found.node);
        } else if (isFolderNode(found.node)) {
            setPathStack(found.path);
        }
    }, [
        rootTree,
        notesTree,
        activeTree,
        isLoading
    ]);

    // Changement de mode de ressources (université ou notes)

    function switchResourceMode(mode) {
        if (mode === resourceMode) return;

        setResourceMode(mode);

        // On repart à la racine du nouvel univers
        setPathStack([]);

        // On réinitialise la recherche
        setSearchQuery('');

        // On réinitialise la pagination
        setCurrentPage(1);

        // On ferme les éventuels contenus ouverts
        setSelectedItem(null);
        setWarningItem(null);

        // Animation
        setNavDirection('forward');
        setTransitionKey((value) => value + 1);

        // On ferme le formulaire éventuel
        setIsSuggesting(false);
    }

    // Calcul des enfants du dossier courant pour l'affichage

    const currentFolderChildren = useMemo(() => {
        if (pathStack.length === 0) {
            return activeTree;
        }

        const currentFolder =
            pathStack[pathStack.length - 1];

        return Array.isArray(currentFolder.children)
            ? currentFolder.children
            : [];
    }, [
        pathStack,
        activeTree
    ]);

    // Fusion des enfants du dossier courant avec les éléments spéciaux pour l'affichage

    const unifiedRootChildren = useMemo(() => {
        if (pathStack.length > 0) {
            return currentFolderChildren;
        }

        if (resourceMode !== 'university') {
            return currentFolderChildren;
        }

        const simulatorItem = {
            isSimulator: true,
            title: 'Simulateur de notes (MCC)',
            name: 'mcc',
            type: 'link'
        };

        const timetableItem = {
            isTimetable: true,
            title: 'Emploi du temps',
            name: 'timetable',
            type: 'link'
        };

        const vacationCountdownItem = {
            isVacationCountdown: true,
            title: 'Décompte avant les vacances',
            name: 'holidays',
            type: 'link'
        };

        return [
            ...currentFolderChildren,
            timetableItem,
            simulatorItem,
            vacationCountdownItem
        ];
    }, [
        currentFolderChildren,
        pathStack,
        resourceMode
    ]);

    // Gestion du fil d'ariane
    const breadcrumbs = useMemo(() => {
        return [
            {
                label: 'Racine'
            },
            ...pathStack.map((folder) => ({
                label:
                    folder.name ||
                    folder.title ||
                    'Dossier'
            }))
        ];
    }, [pathStack]);

    // Barre de recherche et résultats de recherche

    const searchResults = useMemo(() => {
        if (!searchQuery.trim()) {
            return [];
        }

        return searchFiles(
            activeTree,
            searchQuery
        );
    }, [
        activeTree,
        searchQuery
    ]);

    // Pagination des résultats de recherche ou des éléments du dossier courant

    const paginatedItems = useMemo(() => {
        const start =
            (currentPage - 1) *
            itemsPerPage;

        if (searchQuery.trim() !== '') {
            return searchResults.slice(
                start,
                start + itemsPerPage
            );
        }

        return unifiedRootChildren.slice(
            start,
            start + itemsPerPage
        );
    }, [
        unifiedRootChildren,
        searchResults,
        searchQuery,
        currentPage
    ]);

    const totalPages = useMemo(() => {
        const totalItems =
            searchQuery.trim() !== ''
                ? searchResults.length
                : unifiedRootChildren.length;

        return Math.ceil(
            totalItems / itemsPerPage
        );
    }, [
        unifiedRootChildren,
        searchResults,
        searchQuery
    ]);

    // Réinitilisation de la page courant

    useEffect(() => {
        setCurrentPage(1);
    }, [
        pathStack,
        searchQuery,
        resourceMode
    ]);

    // Gestion de la navigation dans les dossiers et ouverture des fichiers

    function openFolder(folder) {
        setNavDirection('forward');

        setTransitionKey(
            (value) => value + 1
        );

        setPathStack(
            (prev) => [...prev, folder]
        );
    }

    function getItemWarning(item) {
        return typeof item?.warning === 'string'
            ? item.warning.trim()
            : '';
    }

    function openItem(item) {
        if (isFolderNode(item)) {
            openFolder(item);
            return;
        }

        setSelectedItem(item);
    }

    function handleItemClick(item) {
        if (getItemWarning(item)) {
            setWarningItem(item);
            return;
        }

        openItem(item);
    }

    function confirmWarningItem() {
        if (!warningItem) return;

        const itemToOpen = warningItem;

        setWarningItem(null);

        openItem(itemToOpen);
    }

    function goBackOneLevel() {
        setNavDirection('back');

        setTransitionKey(
            (value) => value + 1
        );

        setPathStack(
            (prev) => prev.slice(0, -1)
        );
    }

    function goToLevel(levelIndex) {
        setNavDirection(
            levelIndex < pathStack.length - 1
                ? 'back'
                : 'forward'
        );

        setTransitionKey(
            (value) => value + 1
        );

        if (levelIndex < 0) {
            setPathStack([]);
            return;
        }

        setPathStack(
            (prev) =>
                prev.slice(0, levelIndex + 1)
        );
    }

    // Formulaire de proposition de ressource

    const handleSuggestionSubmit = async (e) => {
        e.preventDefault();

        setFormStatus({
            loading: true,
            error: '',
            success: false
        });

        try {
            const response = await fetch(
                '/api/send-email',
                {
                    method: 'POST',
                    headers: {
                        'Content-Type':
                            'application/json'
                    },
                    body: JSON.stringify({
                        type: 'suggestion',
                        ...suggestionForm
                    })
                }
            );

            const result =
                await response.json();

            if (!response.ok) {
                throw new Error(
                    result.error ||
                    'Une erreur est survenue.'
                );
            }

            setFormStatus({
                loading: false,
                error: '',
                success: true
            });

            setSuggestionForm({
                firstname: '',
                lastname: '',
                contact: '',
                resourceLink: '',
                consent: false
            });

            setTimeout(() => {
                setIsSuggesting(false);

                setFormStatus(
                    (prev) => ({
                        ...prev,
                        success: false
                    })
                );
            }, 2500);

        } catch (err) {
            setFormStatus({
                loading: false,
                error: err.message,
                success: false
            });
        }
    };

    return (
        <>
            <div
                className={`ressources-clone-page resource-mode-${resourceMode}`}
            >
                <main className="ressources-clone-shell">

                    <section className="clone-shell-copy">
                        <span className="clone-kicker">
                            {resourceMode === 'university'
                                ? 'Bibliothèque numérique'
                                : 'Carnet de connaissances'}
                        </span>

                        <h1>
                            {resourceMode === 'university'
                                ? 'Ressources et archives'
                                : 'Notes personnelles'}

                            {isBirthday && (
                                <span
                                    className="birthday-cake"
                                    role="img"
                                    aria-label={`${birthdayAge} ans !`}
                                    title={`${birthdayAge} ans !`}
                                >
                                    🎂
                                </span>
                            )}
                        </h1>

                        <p>
                            {resourceMode === 'university'
                                ? "Retrouvez mes notes de cours et toutes les ressources que j'utilise pour mes études."
                                : 'Retrouvez mes connaissances, synthèses et réflexions personnelles.'}
                        </p>
                    </section>

                    <section
                        className="apple-explorer"
                        aria-label="Explorateur de ressources"
                    >

                        <div
                            className={`resource-mode-switch ${resourceMode}`}
                            role="tablist"
                            aria-label="Type de ressources"
                        >
                            <button
                                type="button"
                                role="tab"
                                aria-selected={
                                    resourceMode ===
                                    'university'
                                }
                                className={`resource-mode-option university ${resourceMode ===
                                        'university'
                                        ? 'is-active'
                                        : ''
                                    }`}
                                onClick={() =>
                                    switchResourceMode(
                                        'university'
                                    )
                                }
                            >
                                <i className="fas fa-graduation-cap" />
                                <span>
                                    Université
                                </span>
                            </button>

                            <button
                                type="button"
                                role="tab"
                                aria-selected={
                                    resourceMode ===
                                    'notes'
                                }
                                className={`resource-mode-option notes ${resourceMode ===
                                        'notes'
                                        ? 'is-active'
                                        : ''
                                    }`}
                                onClick={() =>
                                    switchResourceMode(
                                        'notes'
                                    )
                                }
                            >
                                <i className="fas fa-brain" />
                                <span>
                                    Wiki
                                </span>
                            </button>
                        </div>

                        <div className="apple-search-layout">

                            <div className="apple-search-wrapper">
                                <i className="fas fa-search apple-search-icon" />

                                <input
                                    type="text"
                                    className="apple-search-input"
                                    placeholder={
                                        resourceMode ===
                                            'university'
                                            ? 'Rechercher un document...'
                                            : 'Rechercher une note...'
                                    }
                                    value={searchQuery}
                                    onChange={(e) =>
                                        setSearchQuery(
                                            e.target.value
                                        )
                                    }
                                    disabled={
                                        isSuggesting
                                    }
                                />

                                {searchQuery && (
                                    <button
                                        type="button"
                                        className="apple-search-clear"
                                        onClick={() =>
                                            setSearchQuery(
                                                ''
                                            )
                                        }
                                        aria-label="Effacer la recherche"
                                    >
                                        <i className="fas fa-times-circle" />
                                    </button>
                                )}
                            </div>

                            {/* 
                                La contribution reste associée
                                à l'université.
                            */}

                            {resourceMode ===
                                'university' && (
                                    <button
                                        type="button"
                                        className={`apple-suggest-trigger ${isSuggesting
                                                ? 'is-active'
                                                : ''
                                            }`}
                                        onClick={() => {
                                            window.location.assign(
                                                contributeUrl
                                            );
                                        }}
                                        aria-label="Contribuer sur GitHub"
                                        title="Contribuer sur GitHub"
                                    >
                                        <i
                                            className={`fas ${isSuggesting
                                                    ? 'fa-times'
                                                    : 'fa-plus'
                                                }`}
                                        />

                                        <span className="btn-text">
                                            Contribuer
                                        </span>
                                    </button>
                                )}
                        </div>

                        {isSuggesting ? (
                            <div className="apple-form-container">

                                <h2 className="form-title">
                                    Proposer un document
                                </h2>

                                <p className="form-subtitle">
                                    Partagez une ressource utile.
                                    Elle sera vérifiée avant
                                    publication.
                                    <br />

                                    Vous pouvez utiliser
                                    GitHub ou Google Drive
                                    avec un lien public pour
                                    héberger votre document.
                                </p>

                                <form
                                    onSubmit={
                                        handleSuggestionSubmit
                                    }
                                    className="apple-form"
                                >

                                    <div className="form-row-grid">

                                        <div className="form-group">
                                            <label htmlFor="firstname">
                                                Prénom
                                            </label>

                                            <input
                                                type="text"
                                                id="firstname"
                                                required
                                                placeholder="Jean"
                                                value={
                                                    suggestionForm.firstname
                                                }
                                                onChange={(e) =>
                                                    setSuggestionForm({
                                                        ...suggestionForm,
                                                        firstname:
                                                            e.target
                                                                .value
                                                    })
                                                }
                                            />
                                        </div>

                                        <div className="form-group">
                                            <label htmlFor="lastname">
                                                Nom
                                            </label>

                                            <input
                                                type="text"
                                                id="lastname"
                                                required
                                                placeholder="Dupont"
                                                value={
                                                    suggestionForm.lastname
                                                }
                                                onChange={(e) =>
                                                    setSuggestionForm({
                                                        ...suggestionForm,
                                                        lastname:
                                                            e.target
                                                                .value
                                                    })
                                                }
                                            />
                                        </div>

                                    </div>

                                    <div className="form-group">
                                        <label htmlFor="contact">
                                            Moyen de contact
                                        </label>

                                        <input
                                            type="text"
                                            id="contact"
                                            required
                                            placeholder="Email, Discord ou Instagram"
                                            value={
                                                suggestionForm.contact
                                            }
                                            onChange={(e) =>
                                                setSuggestionForm({
                                                    ...suggestionForm,
                                                    contact:
                                                        e.target
                                                            .value
                                                })
                                            }
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label htmlFor="resourceLink">
                                            Lien public vers la ressource
                                        </label>

                                        <input
                                            type="url"
                                            id="resourceLink"
                                            required
                                            placeholder="https://drive.google.com/..."
                                            value={
                                                suggestionForm.resourceLink
                                            }
                                            onChange={(e) =>
                                                setSuggestionForm({
                                                    ...suggestionForm,
                                                    resourceLink:
                                                        e.target
                                                            .value
                                                })
                                            }
                                        />
                                    </div>

                                    <div className="form-group-checkbox">
                                        <label className="apple-checkbox-label">

                                            <input
                                                type="checkbox"
                                                required
                                                checked={
                                                    suggestionForm.consent
                                                }
                                                onChange={(e) =>
                                                    setSuggestionForm({
                                                        ...suggestionForm,
                                                        consent:
                                                            e.target
                                                                .checked
                                                    })
                                                }
                                            />

                                            <span className="checkbox-text">
                                                J'accepte la publication
                                                de ce document sur le
                                                site s'il est validé.
                                            </span>

                                        </label>
                                    </div>

                                    <button
                                        type="submit"
                                        className="apple-btn-primary form-submit"
                                        disabled={
                                            formStatus.loading
                                        }
                                    >
                                        {formStatus.loading
                                            ? 'Envoi...'
                                            : 'Envoyer la proposition'}
                                    </button>

                                    {formStatus.error && (
                                        <p className="form-message error">
                                            {
                                                formStatus.error
                                            }
                                        </p>
                                    )}

                                    {formStatus.success && (
                                        <p className="form-message success">
                                            Merci ! Votre proposition
                                            a été envoyée par e-mail.
                                        </p>
                                    )}

                                </form>
                            </div>
                        ) : (

                            <div
                                key={transitionKey}
                                className={`apple-list-wrap ${navDirection ===
                                        'forward'
                                        ? 'is-forward'
                                        : 'is-back'
                                    }`}
                            >

                                {isLoading && (
                                    <p className="apple-feedback">
                                        Chargement...
                                    </p>
                                )}

                                {loadError && (
                                    <p className="apple-feedback apple-feedback-error">
                                        {loadError}
                                    </p>
                                )}

                                {dataSource ===
                                    'mock' &&
                                    searchQuery.trim() ===
                                    '' && (
                                        <p className="apple-feedback apple-feedback-subtle">
                                            Mode secure : liens
                                            mockés seulement.
                                        </p>
                                    )}

                                {searchQuery.trim() ===
                                    '' && (
                                        <header className="apple-explorer-head">

                                            <button
                                                type="button"
                                                className="apple-back"
                                                aria-label="Remonter d'un dossier"
                                                onClick={
                                                    goBackOneLevel
                                                }
                                                disabled={
                                                    pathStack.length ===
                                                    0
                                                }
                                            >
                                                <i className="fas fa-chevron-left" />
                                            </button>

                                            <nav
                                                className="apple-breadcrumbs"
                                                aria-label="Fil d'ariane"
                                            >
                                                {breadcrumbs.map(
                                                    (
                                                        item,
                                                        index
                                                    ) => (
                                                        <React.Fragment
                                                            key={`${item.label}-${index}`}
                                                        >

                                                            {index >
                                                                0 && (
                                                                    <span className="apple-crumb-separator">
                                                                        /
                                                                    </span>
                                                                )}

                                                            <button
                                                                type="button"
                                                                className={`apple-crumb ${index ===
                                                                        breadcrumbs.length -
                                                                        1
                                                                        ? 'is-current'
                                                                        : ''
                                                                    }`}
                                                                onClick={() =>
                                                                    goToLevel(
                                                                        index -
                                                                        1
                                                                    )
                                                                }
                                                                disabled={
                                                                    index ===
                                                                    breadcrumbs.length -
                                                                    1
                                                                }
                                                            >
                                                                {
                                                                    item.label
                                                                }
                                                            </button>

                                                        </React.Fragment>
                                                    )
                                                )}
                                            </nav>

                                        </header>
                                    )}

                                {searchQuery.trim() !==
                                    '' ? (
                                    <>
                                        <div className="apple-search-results-header">
                                            Résultats de recherche
                                            (
                                            {
                                                searchResults.length
                                            }
                                            )
                                        </div>

                                        {searchResults.length ===
                                            0 ? (
                                            <p className="apple-feedback">
                                                Aucun document ne
                                                correspond à votre
                                                recherche.
                                            </p>
                                        ) : (
                                            <ul className="apple-list">

                                                {paginatedItems.map(
                                                    (
                                                        item,
                                                        index
                                                    ) => {

                                                        const itemPath =
                                                            String(
                                                                item.path ||
                                                                ''
                                                            ).toLowerCase();

                                                        const isPdf =
                                                            itemPath.endsWith(
                                                                '.pdf'
                                                            );

                                                        const isZip =
                                                            itemPath.endsWith(
                                                                '.zip'
                                                            );

                                                        const isMd =
                                                            itemPath.endsWith(
                                                                '.md'
                                                            );

                                                        const isLink =
                                                            item.type ===
                                                            'link';

                                                        const itemLabel =
                                                            item.title ||
                                                            item.name ||
                                                            `Élément ${index +
                                                            1
                                                            }`;

                                                        const itemMeta =
                                                            isLink
                                                                ? 'Lien'
                                                                : isPdf
                                                                    ? 'PDF'
                                                                    : isZip
                                                                        ? 'ZIP'
                                                                        : isMd
                                                                            ? 'Note'
                                                                            : 'Fichier';

                                                        return (
                                                            <li
                                                                key={`${itemLabel}-${index}`}
                                                            >

                                                                <button
                                                                    type="button"
                                                                    className="apple-row"
                                                                    onClick={() =>
                                                                        handleItemClick(
                                                                            item
                                                                        )
                                                                    }
                                                                >

                                                                    <span
                                                                        className={`apple-row-leading ${resourceMode ===
                                                                                'notes'
                                                                                ? 'notes-mode'
                                                                                : 'university-mode'
                                                                            } ${isPdf
                                                                                ? 'is-pdf'
                                                                                : isZip
                                                                                    ? 'is-zip'
                                                                                    : isLink
                                                                                        ? 'is-link'
                                                                                        : isMd
                                                                                            ? 'is-md'
                                                                                            : 'is-file'
                                                                            }`}
                                                                        aria-hidden="true"
                                                                    >
                                                                        <i
                                                                            className={`fas ${isPdf
                                                                                    ? 'fa-file-pdf'
                                                                                    : isZip
                                                                                        ? 'fa-file-archive'
                                                                                        : isLink
                                                                                            ? 'fa-link'
                                                                                            : 'fa-file-alt'
                                                                                }`}
                                                                        />
                                                                    </span>

                                                                    <span className="apple-row-copy">

                                                                        <span className="apple-row-title">
                                                                            {
                                                                                itemLabel
                                                                            }
                                                                        </span>

                                                                        <span className="apple-row-meta">
                                                                            {
                                                                                itemMeta
                                                                            }
                                                                        </span>

                                                                    </span>

                                                                </button>

                                                            </li>
                                                        );
                                                    }
                                                )}

                                            </ul>
                                        )}
                                    </>
                                ) : (
                                    <>
                                        {!isLoading &&
                                            unifiedRootChildren.length ===
                                            0 && (
                                                <p className="apple-feedback">
                                                    Ce dossier est
                                                    vide.
                                                </p>
                                            )}

                                        {!isLoading && (
                                            <ul className="apple-list">

                                                {paginatedItems.map(
                                                    (
                                                        item,
                                                        index
                                                    ) => {

                                                        /*
                                                         * ==========================
                                                         * SIMULATEUR MCC
                                                         * ==========================
                                                         */

                                                        if (
                                                            item.isSimulator
                                                        ) {
                                                            return (
                                                                <li key="mcc-simulator-link">

                                                                    <a
                                                                        href="/mcc"
                                                                        className="apple-row"
                                                                        style={{
                                                                            textDecoration:
                                                                                'none'
                                                                        }}
                                                                    >

                                                                        <span
                                                                            className="apple-row-leading"
                                                                            aria-hidden="true"
                                                                            style={{
                                                                                background:
                                                                                    'linear-gradient(135deg, #ff9500, #ff5e00)',
                                                                                color:
                                                                                    '#fff'
                                                                            }}
                                                                        >
                                                                            <i className="fas fa-calculator" />
                                                                        </span>

                                                                        <span className="apple-row-copy">

                                                                            <span
                                                                                className="apple-row-title"
                                                                                style={{
                                                                                    fontWeight:
                                                                                        '600'
                                                                                }}
                                                                            >
                                                                                Simulateur
                                                                                de
                                                                                notes
                                                                                (MCC)
                                                                            </span>

                                                                            <span className="apple-row-meta">
                                                                                Outil
                                                                                interactif
                                                                            </span>

                                                                        </span>

                                                                    </a>

                                                                </li>
                                                            );
                                                        }

                                                        if (
                                                            item.isTimetable
                                                        ) {
                                                            return (
                                                                <li key="timetable-link">
                                                                    <a
                                                                        href="/timetable"
                                                                        className="apple-row"
                                                                        style={{
                                                                            textDecoration:
                                                                                'none'
                                                                        }}
                                                                    >
                                                                        <span
                                                                            className="apple-row-leading"
                                                                            aria-hidden="true"
                                                                            style={{
                                                                                background:
                                                                                    'linear-gradient(135deg, #1e3a8a, #1e40af)',
                                                                                color:
                                                                                    '#fff'
                                                                            }}
                                                                        >
                                                                            <i className="fas fa-calendar-alt" />
                                                                        </span>

                                                                        <span className="apple-row-copy">
                                                                            <span
                                                                                className="apple-row-title"
                                                                                style={{
                                                                                    fontWeight:
                                                                                        '600'
                                                                                }}
                                                                            >
                                                                                Emploi
                                                                                du
                                                                                temps
                                                                            </span>

                                                                            <span className="apple-row-meta">
                                                                                Outil
                                                                                interactif
                                                                            </span>
                                                                        </span>
                                                                    </a>
                                                                </li>
                                                            );
                                                        }

                                                        if (
                                                            item.isVacationCountdown
                                                        ) {
                                                            return (
                                                                <li key="holidays-countdown-link">

                                                                    <a
                                                                        href="/holidays"
                                                                        className="apple-row"
                                                                        style={{
                                                                            textDecoration:
                                                                                'none'
                                                                        }}
                                                                    >

                                                                        <span
                                                                            className="apple-row-leading"
                                                                            aria-hidden="true"
                                                                            style={{
                                                                                background:
                                                                                    'linear-gradient(135deg, #34c759, #1f9d4a)',
                                                                                color:
                                                                                    '#fff'
                                                                            }}
                                                                        >
                                                                            <i className="fas fa-umbrella-beach" />
                                                                        </span>

                                                                        <span className="apple-row-copy">

                                                                            <span
                                                                                className="apple-row-title"
                                                                                style={{
                                                                                    fontWeight:
                                                                                        '600'
                                                                                }}
                                                                            >
                                                                                Décompte
                                                                                avant
                                                                                les
                                                                                vacances
                                                                            </span>

                                                                            <span className="apple-row-meta">
                                                                                Compte
                                                                                à
                                                                                rebours
                                                                            </span>

                                                                        </span>

                                                                    </a>

                                                                </li>
                                                            );
                                                        }

                                                        /*
                                                         * ==========================
                                                         * ÉLÉMENT STANDARD
                                                         * ==========================
                                                         */

                                                        const folder =
                                                            isFolderNode(
                                                                item
                                                            );

                                                        const file =
                                                            isFileNode(
                                                                item
                                                            );

                                                        const itemPath =
                                                            String(
                                                                item.path ||
                                                                ''
                                                            ).toLowerCase();

                                                        const isPdf =
                                                            file &&
                                                            itemPath.endsWith(
                                                                '.pdf'
                                                            );

                                                        const isZip =
                                                            file &&
                                                            itemPath.endsWith(
                                                                '.zip'
                                                            );

                                                        const isMd =
                                                            file &&
                                                            itemPath.endsWith(
                                                                '.md'
                                                            );

                                                        const isLink =
                                                            item.type ===
                                                            'link';

                                                        const itemLabel =
                                                            item.title ||
                                                            item.name ||
                                                            `Élément ${index +
                                                            1
                                                            }`;

                                                        const itemMeta =
                                                            folder
                                                                ? `${Array.isArray(
                                                                    item.children
                                                                )
                                                                    ? item
                                                                        .children
                                                                        .length
                                                                    : 0
                                                                } élément(s)`
                                                                : isLink
                                                                    ? 'Lien'
                                                                    : isPdf
                                                                        ? 'PDF'
                                                                        : isZip
                                                                            ? 'ZIP'
                                                                            : isMd
                                                                                ? 'Note'
                                                                                : 'Fichier quelconque';

                                                        return (
                                                            <li
                                                                key={`${itemLabel}-${index}`}
                                                            >

                                                                <button
                                                                    type="button"
                                                                    className="apple-row"
                                                                    onClick={() =>
                                                                        handleItemClick(
                                                                            item
                                                                        )
                                                                    }
                                                                    onDoubleClick={() =>
                                                                        handleItemClick(
                                                                            item
                                                                        )
                                                                    }
                                                                >

                                                                    <span
                                                                        className={`apple-row-leading ${resourceMode ===
                                                                                'notes'
                                                                                ? 'notes-mode'
                                                                                : 'university-mode'
                                                                            } ${folder
                                                                                ? 'is-folder'
                                                                                : isPdf
                                                                                    ? 'is-pdf'
                                                                                    : isZip
                                                                                        ? 'is-zip'
                                                                                        : isLink
                                                                                            ? 'is-link'
                                                                                            : isMd
                                                                                                ? 'is-md'
                                                                                                : 'is-file'
                                                                            }`}
                                                                        aria-hidden="true"
                                                                    >

                                                                        <i
                                                                            className={`fas ${folder
                                                                                    ? 'fa-folder'
                                                                                    : isPdf
                                                                                        ? 'fa-file-pdf'
                                                                                        : isZip
                                                                                            ? 'fa-file-archive'
                                                                                            : isLink
                                                                                                ? 'fa-link'
                                                                                                : 'fa-file-alt'
                                                                                }`}
                                                                        />

                                                                    </span>

                                                                    <span className="apple-row-copy">

                                                                        <span className="apple-row-title">
                                                                            {
                                                                                itemLabel
                                                                            }
                                                                        </span>

                                                                        <span className="apple-row-meta">
                                                                            {
                                                                                itemMeta
                                                                            }
                                                                        </span>

                                                                    </span>

                                                                </button>

                                                            </li>
                                                        );
                                                    }
                                                )}

                                            </ul>
                                        )}
                                    </>
                                )}

                                {totalPages > 1 && (
                                    <nav
                                        className="apple-pagination"
                                        aria-label="Pagination"
                                    >

                                        <button
                                            type="button"
                                            className="pagination-btn"
                                            onClick={() =>
                                                setCurrentPage(
                                                    (p) =>
                                                        Math.max(
                                                            1,
                                                            p - 1
                                                        )
                                                )
                                            }
                                            disabled={
                                                currentPage ===
                                                1
                                            }
                                            aria-label="Page précédente"
                                        >
                                            <i className="fas fa-chevron-left" />
                                        </button>

                                        {Array.from(
                                            {
                                                length:
                                                    totalPages
                                            },
                                            (_, i) =>
                                                i + 1
                                        ).map(
                                            (page) => (
                                                <button
                                                    key={
                                                        page
                                                    }
                                                    type="button"
                                                    className={`pagination-btn ${currentPage ===
                                                            page
                                                            ? 'is-active'
                                                            : ''
                                                        }`}
                                                    onClick={() =>
                                                        setCurrentPage(
                                                            page
                                                        )
                                                    }
                                                    disabled={
                                                        currentPage ===
                                                        page
                                                    }
                                                >
                                                    {
                                                        page
                                                    }
                                                </button>
                                            )
                                        )}

                                        <button
                                            type="button"
                                            className="pagination-btn"
                                            onClick={() =>
                                                setCurrentPage(
                                                    (p) =>
                                                        Math.min(
                                                            totalPages,
                                                            p +
                                                            1
                                                        )
                                                )
                                            }
                                            disabled={
                                                currentPage ===
                                                totalPages
                                            }
                                            aria-label="Page suivante"
                                        >
                                            <i className="fas fa-chevron-right" />
                                        </button>

                                    </nav>
                                )}

                            </div>
                        )}

                    </section>
                </main>

                <DockNav />

                <div
                    className="clone-glow clone-glow-a"
                    aria-hidden="true"
                />

                <div
                    className="clone-glow clone-glow-b"
                    aria-hidden="true"
                />

            </div>

            <AventPromoModal
                isOpen={isAventPromoOpen}
                onClose={() => setIsAventPromoOpen(false)}
                onDiscover={handleOpenAventCalendar}
            />
            <WarningModal
                item={warningItem}
                isOpen={!!warningItem}
                onClose={() =>
                    setWarningItem(null)
                }
                onConfirm={
                    confirmWarningItem
                }
            />

            <ResourceViewerModal
                item={selectedItem}
                isOpen={!!selectedItem}
                onClose={() =>
                    setSelectedItem(null)
                }
            />
        </>
    );
}
