'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import DockNav from '../assets/components/DockNav';

const MATIERES = [
    {
        key: 'algo5',
        label: "Algorithmique 5",
        desc: 'Étude et algorithmique sur les graphes (parcours, chemins, etc.).',
        icon: 'fa-sitemap',
        disabled: false
    },
    {
        key: 'se',
        label: "Système d'Exploitation",
        desc: 'Maîtriser les concepts de bases d\'Unix.',
        icon: 'fa-terminal',
        disabled: false
    },
    {
        key: 'pf',
        label: "Prog. Fonctionnelle",
        desc: 'Bases de la programmation fonctionnelle avec OCaml.',
        icon: 'fa-code-branch',
        disabled: false
    },
    {
        key: 'groupes',
        label: "Groupes et actions",
        desc: 'Notions de la théorie des groupes et des actions de groupe.',
        icon: 'fa-shapes',
        disabled: false
    },
    {
        key: 'diff',
        label: "Calcul Différentiel",
        desc: 'Maîtrise du calcul différentiel en dimension finie, étude locale.',
        icon: 'fa-chart-line',
        disabled: false
    },
    {
        key: 'integ',
        label: "Intégration et Probabilités",
        desc: 'Étude des probabilités continues et liens avec l\'intégration.',
        icon: 'fa-infinity',
        disabled: false
    },
    {
        key: 'anglais',
        label: "Anglais",
        desc: 'Keep calm and stay positive, it won\'t be difficult :)',
        icon: 'fa-language',
        disabled: true
    },
];

function isEmpty(value) {
    return String(value ?? '').trim() === '';
}

function getRequiredExamGrade(calculateNote) {
    if (calculateNote(0) >= 10) {
        return 0;
    }

    if (calculateNote(20) < 10) {
        return null;
    }

    let low = 0;
    let high = 20;
    for (let index = 0; index < 30; index += 1) {
        const middle = (low + high) / 2;
        if (calculateNote(middle) >= 10) {
            high = middle;
        } else {
            low = middle;
        }
    }

    return Number(high.toFixed(2));
}

export default function Simulateur() {
    // État pour la navigation (si nul, on affiche les grosses cartes)
    const [selectedMatiere, setSelectedMatiere] = useState(null);

    // Chargement initial depuis le localStorage
    const getInitial = (key, def) => {
        if (typeof window === 'undefined') return def;
        try {
            const val = localStorage.getItem(key);
            return val ? JSON.parse(val) : def;
        } catch {
            return def;
        }
    };

    const [groupes, setGroupes] = useState(() => getInitial('simulateur_groupes', { CC: '', E: '' }));
    const [algo, setAlgo] = useState(() => getInitial('simulateur_algo', { CC1: '', CC2: '', E: '' }));
    const [progFonct, setProgFonct] = useState(() => getInitial('simulateur_progFonct', { P: '', E: '' }));
    const [proba, setProba] = useState(() => getInitial('simulateur_proba', { CC: '', E: '' }));
    const [calculDiff, setCalculDiff] = useState(() => getInitial('simulateur_calculDiff', { CC: '', E: '' }));
    const [results, setResults] = useState({ groupes: null, algo: null, progFonct: null, proba: null, calculDiff: null });

    // Synchronisation localStorage
    useEffect(() => {
        localStorage.setItem('simulateur_groupes', JSON.stringify(groupes));
        calcGroupes();
    }, [groupes]);

    useEffect(() => {
        localStorage.setItem('simulateur_algo', JSON.stringify(algo));
        calcAlgo();
    }, [algo]);

    useEffect(() => {
        localStorage.setItem('simulateur_progFonct', JSON.stringify(progFonct));
        calcProgFonct();
    }, [progFonct]);

    useEffect(() => {
        localStorage.setItem('simulateur_proba', JSON.stringify(proba));
        calcProba();
    }, [proba]);

    useEffect(() => {
        localStorage.setItem('simulateur_calculDiff', JSON.stringify(calculDiff));
        calcCalculDiff();
    }, [calculDiff]);

    // Programmation fonctionnelle (max(1/3 2/3, 1))
    function calcProgFonct() {
        const P = parseFloat(progFonct.P) || 0;
        const E = parseFloat(progFonct.E) || 0;

        // NF1 = max(P/3 + 2/3*E, E)
        const NF1 = Math.max(P / 3 + (2 / 3) * E, E);
        const requiredExam = isEmpty(progFonct.E)
            ? getRequiredExamGrade(exam => Math.max(P / 3 + (2 / 3) * exam, exam))
            : null;
        setResults(r => ({ ...r, progFonct: { NF1: NF1.toFixed(2), requiredExam } }));
    }

    // Intégration et Probabilités (PR5)
    function calcProba() {
        const CC = parseFloat(proba.CC) || 0;
        const E = parseFloat(proba.E) || 0;

        // NF1 = max((CC + E) / 2, E)
        const NF1 = Math.max((CC + E) / 2, E);
        const requiredExam = isEmpty(proba.E)
            ? getRequiredExamGrade(exam => Math.max((CC + exam) / 2, exam))
            : null;
        setResults(r => ({ ...r, proba: { NF1: NF1.toFixed(2), requiredExam } }));
    }

    // Groupes et actions (GA5)
    function calcGroupes() {
        const CC = parseFloat(groupes.CC) || 0;
        const E = parseFloat(groupes.E) || 0;

        // NF1 = max((CC + E) / 2, E)
        const NF1 = Math.max((CC + E) / 2, E);
        const requiredExam = isEmpty(groupes.E)
            ? getRequiredExamGrade(exam => Math.max((CC + exam) / 2, exam))
            : null;
        setResults(r => ({ ...r, groupes: { NF1: NF1.toFixed(2), requiredExam } }));
    }

    // Algo
    function calcAlgo() {
        const CC1 = parseFloat(algo.CC1) || 0;
        const CC2 = parseFloat(algo.CC2) || 0;
        const E = parseFloat(algo.E) || 0;

        // NF1 NF = CC1/4 + CC2/4 + E/2 AVANT harmonisation
        const NF1 = CC1 / 4 + CC2 / 4 + E / 2;
        const requiredExam = isEmpty(algo.E)
            ? getRequiredExamGrade(exam => CC1 / 4 + CC2 / 4 + exam / 2)
            : null;
        setResults(r => ({ ...r, algo: { NF1: NF1.toFixed(2), requiredExam } }));
    }

    // Calcul Différentiel (CD5)
    function calcCalculDiff() {
        const CC = parseFloat(calculDiff.CC) || 0;
        const E = parseFloat(calculDiff.E) || 0;

        // NF1 = max((CC + E) / 2, E)
        const NF1 = Math.max((CC + E) / 2, E);
        const requiredExam = isEmpty(calculDiff.E)
            ? getRequiredExamGrade(exam => Math.max((CC + exam) / 2, exam))
            : null;
        setResults(r => ({ ...r, calculDiff: { NF1: NF1.toFixed(2), requiredExam } }));
    }

    return (
        <div className="simulateur-page">

            <main className="simulateur-shell">
                <section className="simulateur-shell-copy">
                    <span className="simulateur-kicker">Simulateur de notes</span>
                    <h1>Calculateur de moyenne (MCC)</h1>
                    <p>
                        Simulez vos notes pour les UE de l'année en cours. Les simulateurs sont basés sur les formules données par les responsables d'UE.
                    </p>
                </section>

                {/* ÉCRAN 1 : CHOIX DE LA MATIÈRE */}
                {selectedMatiere === null ? (
                    <div className="subjects-grid">
                        {MATIERES.map((m) => (
                            <button
                                key={m.key}
                                type="button"
                                className={`subject-card ${m.disabled ? 'is-disabled' : ''}`}
                                onClick={() => !m.disabled && setSelectedMatiere(m.key)}
                                disabled={m.disabled}
                            >
                                {m.disabled && <span className="coming-soon-tag">Bientôt</span>}
                                <span className={`subject-icon is-${m.key}`} aria-hidden="true">
                                    <i className={`fas ${m.icon}`} />
                                </span>
                                <div>
                                    <h2 className="subject-title">{m.label}</h2>
                                    <p className="subject-desc">{m.desc}</p>
                                </div>
                            </button>
                        ))}
                    </div>
                ) : (
                    /* ÉCRAN 2 : ACCÈS AU SIMULATEUR */
                    <div className="simulator-panel">
                        <header className="simulator-header">
                            <button
                                type="button"
                                className="simulator-back"
                                onClick={() => setSelectedMatiere(null)}
                                aria-label="Retour au choix de la matière"
                            >
                                <i className="fas fa-chevron-left" />
                            </button>
                            <h2 className="simulator-subject-title">
                                {MATIERES.find((m) => m.key === selectedMatiere)?.label}
                            </h2>
                        </header>

                        <div className="simulator-body">

                            {/* FORMULAIRE GROUPES (GA5) */}
                            {selectedMatiere === 'groupes' && (
                                <div className="simulator-form">
                                    <div className="input-container-row">
                                        <div className="input-group">
                                            <label htmlFor="cc_groupes">Contrôle Continu (décembre)</label>
                                            <input id="cc_groupes" type="number" placeholder="CC" className="apple-input" value={groupes.CC ?? ''} onChange={e => setGroupes({ ...groupes, CC: e.target.value })} />
                                        </div>
                                        <div className="input-group">
                                            <label htmlFor="e_groupes">Examen (janvier)</label>
                                            <input id="e_groupes" type="number" placeholder="E" className="apple-input" value={groupes.E ?? ''} onChange={e => setGroupes({ ...groupes, E: e.target.value })} />
                                        </div>
                                    </div>

                                    <div className="simulator-formula">
                                        <p>Formule de calcul : <b>NF1 = max((CC + E) / 2, E)</b></p>
                                        <p>
                                            Contenu des évaluations :{' '}
                                            <Link href="/ressources?slug=ga5-programme">
                                                consulter le programme de GA5
                                            </Link>
                                            .
                                        </p>
                                    </div>

                                    <div className="action-buttons">
                                        <button type="button" onClick={calcGroupes} className="apple-btn-calc">Calculer</button>
                                    </div>
                                    {results.groupes && (
                                        <div className="simulator-results">
                                            <p className="result-text">Note finale calculée (NF1) : <b>{results.groupes.NF1} / 20</b></p>
                                            <NoteProgressBar value={parseFloat(results.groupes.NF1)} requiredExam={results.groupes.requiredExam} />
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* FORMULAIRE ALGO */}
                            {selectedMatiere === 'algo5' && (
                                <div className="simulator-form">
                                    <div className="input-container-row">
                                        <div className="input-group">
                                            <label htmlFor="cc1_algo">Contrôle Continu 1</label>
                                            <input id="cc1_algo" type="number" placeholder="CC1" className="apple-input" value={algo.CC1} onChange={e => setAlgo({ ...algo, CC1: e.target.value })} />
                                        </div>
                                        <div className="input-group">
                                            <label htmlFor="cc2_algo">Contrôle Continu 2</label>
                                            <input id="cc2_algo" type="number" placeholder="CC2" className="apple-input" value={algo.CC2} onChange={e => setAlgo({ ...algo, CC2: e.target.value })} />
                                        </div>
                                        <div className="input-group">
                                            <label htmlFor="e_algo">Note Examen</label>
                                            <input id="e_algo" type="number" placeholder="E" className="apple-input" value={algo.E} onChange={e => setAlgo({ ...algo, E: e.target.value })} />
                                        </div>
                                    </div>

                                    <div className="simulator-formula">
                                        <p>Formule de calcul : <b>NF1 = CC1 / 4 + CC2 / 4 + E / 2</b><br />
                                            En cas d'absence en CC1 ou CC2, la note diffère :
                                            <ul>
                                                <li>Absence justifiée : CC/3 + 2/3*E</li>
                                                <li>Absence non justifiée : la note du CC est remplacée par 0</li>
                                            </ul>
                                            <b>IMPORTANT : La note calculée ne tient pas compte de l'harmonisation des notes qui aura lieu en fin de semestre.</b>
                                        </p>
                                        <p>Contenu des évaluations : on attend des informations, mais les enseignants n'ont pas encore répondu.</p>
                                    </div>

                                    <div className="action-buttons">
                                        <button type="button" onClick={calcAlgo} className="apple-btn-calc">Calculer</button>
                                    </div>
                                    {results.algo && (
                                        <div className="simulator-results">
                                            <p className="result-text">Note finale calculée (NF1) : <b>{results.algo.NF1} / 20</b></p>
                                            <NoteProgressBar value={parseFloat(results.algo.NF1)} requiredExam={results.algo.requiredExam} />
                                        </div>
                                    )}
                                </div>
                            )}

                            {selectedMatiere === 'pf' && (
                                <div className="simulator-form">
                                    <div className="input-container-row">
                                        <div className="input-group">
                                            <label htmlFor="p_pf">Partiel</label>
                                            <input id="p_pf" type="number" placeholder="P" className="apple-input" value={progFonct.P} onChange={e => setProgFonct({ ...progFonct, P: e.target.value })} />
                                        </div>
                                        <div className="input-group">
                                            <label htmlFor="e_pf">Note Examen</label>
                                            <input id="e_pf" type="number" placeholder="E" className="apple-input" value={progFonct.E} onChange={e => setProgFonct({ ...progFonct, E: e.target.value })} />
                                        </div>
                                    </div>

                                    <div className="simulator-formula">
                                        <p>Formule de calcul : <b>NF1 = max(P / 3 + 2 / 3 * E, E)</b></p>
                                        <p>Contenu des évaluations : on attend des informations, mais les enseignants n'ont pas encore répondu.</p>
                                    </div>

                                    <div className="action-buttons">
                                        <button type="button" onClick={calcProgFonct} className="apple-btn-calc">Calculer</button>
                                    </div>
                                    {results.progFonct && (
                                        <div className="simulator-results">
                                            <p className="result-text">Note finale calculée (NF1) : <b>{results.progFonct.NF1} / 20</b></p>
                                            <NoteProgressBar value={parseFloat(results.progFonct.NF1)} requiredExam={results.progFonct.requiredExam} />
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* FORMULAIRE PROBA (PR5) */}
                            {selectedMatiere === 'integ' && (
                                <div className="simulator-form">
                                    <div className="input-container-row">
                                        <div className="input-group">
                                            <label htmlFor="cc_proba">Contrôle Continu (décembre)</label>
                                            <input id="cc_proba" type="number" placeholder="CC" className="apple-input" value={proba.CC ?? ''} onChange={e => setProba({ ...proba, CC: e.target.value })} />
                                        </div>
                                        <div className="input-group">
                                            <label htmlFor="e_proba">Examen (janvier)</label>
                                            <input id="e_proba" type="number" placeholder="E" className="apple-input" value={proba.E ?? ''} onChange={e => setProba({ ...proba, E: e.target.value })} />
                                        </div>
                                    </div>

                                    <div className="simulator-formula">
                                        <p>Formule de calcul : <b>NF1 = max((CC + E) / 2, E)</b></p>
                                        <p>
                                            Contenu des évaluations :{' '}
                                            <Link href="/ressources?slug=pr5-programme">
                                                consulter le programme de PR5
                                            </Link>
                                            .
                                        </p>
                                    </div>

                                    <div className="action-buttons">
                                        <button type="button" onClick={calcProba} className="apple-btn-calc">Calculer</button>
                                    </div>
                                    {results.proba && (
                                        <div className="simulator-results">
                                            <p className="result-text">Note finale calculée (NF1) : <b>{results.proba.NF1} / 20</b></p>
                                            <NoteProgressBar value={parseFloat(results.proba.NF1)} requiredExam={results.proba.requiredExam} />
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* FORMULAIRE CALCUL DIFF (CD5) */}
                            {selectedMatiere === 'diff' && (
                                <div className="simulator-form">
                                    <div className="input-container-row">
                                        <div className="input-group">
                                            <label htmlFor="cc_diff">Contrôle Continu (décembre)</label>
                                            <input id="cc_diff" type="number" placeholder="CC" className="apple-input" value={calculDiff.CC ?? ''} onChange={e => setCalculDiff({ ...calculDiff, CC: e.target.value })} />
                                        </div>
                                        <div className="input-group">
                                            <label htmlFor="e_diff">Examen (janvier)</label>
                                            <input id="e_diff" type="number" placeholder="E" className="apple-input" value={calculDiff.E ?? ''} onChange={e => setCalculDiff({ ...calculDiff, E: e.target.value })} />
                                        </div>
                                    </div>

                                    <div className="simulator-formula">
                                        <p>Formule de calcul : <b>NF1 = max((CC + E) / 2, E)</b></p>
                                        <p>
                                            Contenu des évaluations : tout ce qui a été vu en présentiel seulement (avec en bonus peut-être une partie différentiabilité, pas sûr).
                                        </p>
                                    </div>

                                    <div className="action-buttons">
                                        <button type="button" onClick={calcCalculDiff} className="apple-btn-calc">Calculer</button>
                                    </div>
                                    {results.calculDiff && (
                                        <div className="simulator-results">
                                            <p className="result-text">Note finale calculée (NF1) : <b>{results.calculDiff.NF1} / 20</b></p>
                                            <NoteProgressBar value={parseFloat(results.calculDiff.NF1)} requiredExam={results.calculDiff.requiredExam} />
                                        </div>
                                    )}
                                </div>
                            )}

                            {selectedMatiere === 'se' &&
                                <div className="simulator-form">
                                    <p className="coming-soon-text">Le simulateur pour cette matière n'est pas disponible, l'enseignante n'ayant pas donné de formule explicite.</p>
                                    <div className="simulator-formula">
                                        <p>Évaluations : examen écrit (probablement en janvier), un projet (en trinôme) et deux QCM (un au moment des vacances, un autre plus tard).</p>
                                        <p>Contenu des évaluations : on attend des informations, mais les enseignants n'ont pas encore répondu.</p>
                                    </div>
                                </div>
                            }

                            {selectedMatiere !== 'groupes' && selectedMatiere !== 'algo5' && selectedMatiere !== 'pf' && selectedMatiere !== 'integ' && selectedMatiere !== 'diff' && selectedMatiere !== 'se' && (
                                <div className="simulator-form">
                                    <p className="coming-soon-text">Le simulateur pour cette matière n'est pas encore disponible. Revenez plus tard !</p>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </main>

            <DockNav />
            <div className="glow glow-a" aria-hidden="true" />
            <div className="glow glow-b" aria-hidden="true" />
        </div>
    );
}

// Progress bar composant épurée
function NoteProgressBar({ value, requiredExam }) {
    let color = '#d32f2f', label = 'Défaillant';
    if (value >= 16) {
        color = '#34c759'; label = 'Très bien'; // Teinte vert Apple
    } else if (value >= 14) {
        color = '#30b0c7'; label = 'Bien'; // Teinte cyan Apple
    } else if (value >= 12) {
        color = '#007aff'; label = 'Assez bien'; // Teinte bleu Apple
    } else if (value >= 10) {
        color = '#ff9500'; label = 'Validé'; // Teinte orange Apple
    }

    const [showBadge, setShowBadge] = useState(false);

    return (
        <div className="progress-container">
            <div
                className="progress-track"
                onMouseEnter={() => setShowBadge(true)}
                onMouseLeave={() => setShowBadge(false)}
            >
                <div
                    className="progress-fill"
                    style={{
                        width: `${Math.max(0, Math.min(20, value)) * 5}%`,
                        background: color
                    }}
                >
                    {value !== undefined && !isNaN(value) ? `${value} / 20` : ''}
                </div>
            </div>
            {requiredExam !== null && requiredExam !== undefined && (
                <p className="required-exam-note">
                    Note d'examen nécessaire pour valider : <b>{requiredExam.toFixed(2)} / 20</b>
                </p>
            )}
            {showBadge && (
                <div className="progress-badge">
                    {label}
                </div>
            )}
        </div>
    );
}