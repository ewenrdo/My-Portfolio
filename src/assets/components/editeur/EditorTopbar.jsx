'use client';

import React from 'react';
import CreditsModal from './CreditsModal';

function ViewButton({ value, current, onChange, children, className = '' }) {
    return (
        <button
            type="button"
            className={`${current === value ? 'is-active' : ''} ${className}`.trim()}
            aria-pressed={current === value}
            onClick={() => onChange(value)}
        >
            {children}
        </button>
    );
}

export default function EditorTopbar({
    path,
    dirty,
    sidebarOpen,
    onToggleSidebar,
    view,
    onViewChange,
    onPublish,
    canPublish,
    isSaving,
    onShowSource,
    isAuthenticated,
    onLogout,
    credits,
    onCreditsChange,
}) {
    const [creditsOpen, setCreditsOpen] = React.useState(false);
    const segments = path ? path.split('/') : [];
    return (
        <header className="latex-workspace-topbar">
            <div className="latex-topbar-document">
                <button
                    className="latex-sidebar-toggle"
                    type="button"
                    aria-label={sidebarOpen ? 'Fermer le panneau de fichiers' : 'Ouvrir le panneau de fichiers'}
                    aria-expanded={sidebarOpen}
                    onClick={onToggleSidebar}
                >
                    <i className="fas fa-bars" aria-hidden="true" />
                </button>
                <nav className="latex-breadcrumbs" aria-label="Chemin du fichier">
                    {segments.length ? segments.map((segment, index) => (
                        <React.Fragment key={`${segment}-${index}`}>
                            {index > 0 && <span className="latex-breadcrumb-divider">/</span>}
                            <span className={index === segments.length - 1 ? 'is-current' : ''}>{segment}</span>
                        </React.Fragment>
                    )) : <span className="is-current">Aucun document ouvert</span>}
                </nav>
            </div>

            <div className={`latex-save-status ${dirty ? 'is-dirty' : ''}`}>
                <span aria-hidden="true">{dirty ? '●' : '✓'}</span>
                {dirty ? 'Modifications non publiées' : 'Sauvegardé'}
            </div>

            <div className="latex-topbar-actions">
                <div className="latex-view-switch" role="group" aria-label="Vue de l’éditeur">
                    <ViewButton value="editor" current={view} onChange={onViewChange} className="latex-view-mobile">Éditeur</ViewButton>
                    <ViewButton value="split" current={view} onChange={onViewChange} className="latex-view-split" title="Éditeur + aperçu">Split</ViewButton>
                    <ViewButton value="preview" current={view} onChange={onViewChange} className="latex-view-mobile">Aperçu</ViewButton>
                </div>
                <button type="button" className="latex-source-button" onClick={onShowSource} disabled={!path}>
                    <i className="fas fa-code" aria-hidden="true" />
                    <span>Code .tex</span>
                </button>
                <button type="button" className="latex-source-button latex-credits-button" onClick={() => setCreditsOpen(true)} disabled={!path} aria-label="Crédits et licence" title="Crédits & Licence">
                    <i className="fas fa-award" aria-hidden="true" />
                    <span>Crédits &amp; Licence</span>
                </button>
                {isAuthenticated && (
                    <button type="button" className="latex-logout-icon" onClick={onLogout} aria-label="Fermer la session de publication" title="Se déconnecter">
                        <i className="fas fa-arrow-right-from-bracket" aria-hidden="true" />
                    </button>
                )}
                <button
                    type="button"
                    className="latex-publish-button"
                    onClick={onPublish}
                    disabled={!canPublish || isSaving}
                >
                    {isSaving ? 'Publication…' : 'Publier'}
                </button>
            </div>
            <CreditsModal
                open={creditsOpen}
                value={credits}
                onClose={() => setCreditsOpen(false)}
                onSave={(value) => { onCreditsChange(value); setCreditsOpen(false); }}
            />
        </header>
    );
}
