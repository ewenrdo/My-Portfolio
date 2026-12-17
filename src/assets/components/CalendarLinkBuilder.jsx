'use client';

import { useState } from 'react';

export default function CalendarLinkBuilder({ courses }) {
    const [selectedCodes, setSelectedCodes] = useState([]);
    const origin = typeof window === 'undefined' ? 'https://www.ewenrdo.fr' : window.location.origin;
    const calendarUrl = `${origin}/api/calendar.ics${selectedCodes.length
        ? `?courses=${encodeURIComponent(selectedCodes.join(','))}`
        : ''}`;

    function toggleCourse(code) {
        setSelectedCodes((current) => (
            current.includes(code)
                ? current.filter((currentCode) => currentCode !== code)
                : [...current, code]
        ));
    }

    return (
        <div className="api-calendar-builder">
            <details className="api-course-dropdown">
                <summary>
                    {selectedCodes.length
                        ? `${selectedCodes.length} matière${selectedCodes.length > 1 ? 's' : ''} sélectionnée${selectedCodes.length > 1 ? 's' : ''}`
                        : 'Choisir les matières'}
                </summary>
                <div className="api-course-options">
                    {courses.filter((course) => course.code).map((course) => (
                        <label key={course.code}>
                            <input
                                type="checkbox"
                                checked={selectedCodes.includes(course.code)}
                                onChange={() => toggleCourse(course.code)}
                            />
                            <span>{course.name}</span>
                            <code>{course.code}</code>
                        </label>
                    ))}
                </div>
            </details>
            <p className="api-calendar-note">
                {selectedCodes.length
                    ? 'Les cours du tronc commun affichés dans l’emploi du temps sont également inclus.'
                    : 'Aucune sélection : tous les cours sont retournés.'}
            </p>
            <pre><code>{calendarUrl}</code></pre>
        </div>
    );
}
