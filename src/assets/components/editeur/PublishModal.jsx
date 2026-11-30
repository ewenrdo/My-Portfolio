'use client';

import React, { useEffect, useRef } from 'react';

export default function PublishModal({
    open,
    path,
    preview,
    commitMessage,
    onCommitMessageChange,
    authenticated,
    authEnabled,
    credential,
    onPasswordChange,
    remember,
    onRememberChange,
    loading,
    error,
    onClose,
    onConfirm,
}) {
    const passwordRef = useRef(null);
    useEffect(() => {
        if (open && !authenticated) passwordRef.current?.focus();
    }, [open, authenticated]);
    if (!open) return null;

    return (
        <div className="latex-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget && !loading) onClose();
        }}>
            <form className="latex-publish-modal" role="dialog" aria-modal="true" aria-labelledby="latex-publish-title" onSubmit={(event) => {
                event.preventDefault();
                onConfirm();
            }}>
                <button type="button" className="latex-modal-close" aria-label="Fermer" onClick={onClose} disabled={loading}>×</button>
                <span className="latex-modal-kicker">Publication GitHub</span>
                <h2 id="latex-publish-title">Prêt à publier ?</h2>
                <p className="latex-publish-path"><i className="fas fa-file-lines" aria-hidden="true" />{path}</p>
                <div className="latex-publish-preview">
                    <span>Aperçu des modifications</span>
                    <pre>{preview || 'Document vide'}</pre>
                </div>
                <label htmlFor="latex-commit-message">Message de commit</label>
                <input id="latex-commit-message" value={commitMessage} onChange={(event) => onCommitMessageChange(event.target.value)} required />
                {!authenticated && authEnabled ? (
                    <>
                        <label htmlFor="latex-editor-password">Mot de passe de l’éditeur</label>
                        <input
                            ref={passwordRef}
                            id="latex-editor-password"
                            type="password"
                            autoComplete="current-password"
                            value={credential}
                            onChange={(event) => onPasswordChange(event.target.value)}
                            placeholder="Votre mot de passe"
                            required
                        />
                        <label className="latex-remember-check">
                            <input type="checkbox" checked={remember} onChange={(event) => onRememberChange(event.target.checked)} />
                            Rester connecté sur cette session
                        </label>
                    </>
                ) : authenticated ? <p className="latex-publish-authenticated"><i className="fas fa-shield-halved" aria-hidden="true" /> Session éditeur authentifiée.</p>
                    : <div className="latex-modal-error">Publication indisponible : configurez LATEX_EDITOR_PASSWORD sur le serveur.</div>}
                {error && <div className="latex-modal-error" role="alert">{error}</div>}
                <div className="latex-publish-modal-actions">
                    <button type="button" className="latex-cancel-button" onClick={onClose} disabled={loading}>Annuler</button>
                    <button type="submit" className="latex-publish-button" disabled={loading || !authEnabled || !commitMessage.trim() || (!authenticated && !credential)}>
                        {loading ? <><i className="fas fa-circle-notch fa-spin" /> Publication…</> : 'Confirmer et publier sur GitHub'}
                    </button>
                </div>
            </form>
        </div>
    );
}
