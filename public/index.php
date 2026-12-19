<!DOCTYPE html>
<html lang="fr">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta
            name="description"
            content="Laboratoire interactif consacré aux injections SQL"
        >
        <meta name="author" content="Oussam SALAH">
        <meta name="color-scheme" content="dark">
        <title>SQLi Lab - Parcours interactif</title>
        <link rel="stylesheet" href="/assets/style.css?v=8">
        <script src="/assets/authorization.js?v=8"></script>
        <script type="module" src="/assets/app.js?v=8"></script>
    </head>
    <body class="course-theme">
        <header class="app-header course-header">
            <button
                class="menu-button"
                type="button"
                aria-label="Ouvrir la liste des scénarios"
                aria-controls="scenario-nav"
                aria-expanded="false"
            >
                <span></span>
                <span></span>
                <span></span>
            </button>
            <a class="brand" href="#home" aria-label="SQLi Lab - Accueil">
                <span>SQLi</span> Lab
            </a>
            <p class="project-name">Projet - Sécurité des Applications Web et Mobile</p>
            <div class="course-progress">
                <strong>Module SQLi</strong>
                <span class="progress-track" aria-hidden="true"><span id="progress-fill"></span></span>
                <span class="progress">Progression : <span id="progress-value">0 / 8 (0 %)</span></span>
            </div>
        </header>

        <div class="app-shell">
            <aside class="sidebar" id="scenario-nav" aria-label="Liste des scénarios">
                <h2>Scénarios</h2>
                <nav aria-label="Navigation des scénarios">
                    <ol class="scenario-list" id="scenario-list"></ol>
                </nav>
            </aside>
            <button class="sidebar-scrim" type="button" aria-label="Fermer la navigation" tabindex="-1"></button>

            <main class="page-content" id="main-content" tabindex="-1">
                <section class="home" id="home-view" aria-labelledby="home-title">
                    <header class="home-introduction">
                        <p class="lesson-kicker">Parcours · SQLi Lab</p>
                        <h1 id="home-title">Huit scénarios pour comprendre la frontière entre donnée et instruction</h1>
                        <p class="home-lead">
                            Ce parcours reprend les sept scénarios du laboratoire original sous la forme d'une
                            progression. Chaque module confronte une implémentation vulnérable à une correction
                            structurelle, puis conserve les traces utiles à l'analyse : SQL, paramètres, résultat
                            client et durée.
                        </p>
                        <p class="home-context">
                            Le huitième scénario étend le parcours au contrôle d'autorisation. Il suit la création
                            d'un compte, l'authentification et l'accès à trois ressources dans une base isolée.
                        </p>
                        <p class="home-context">
                            Pour rendre les résultats concrets, le laboratoire simule une petite application bancaire.
                            La table <code>users</code> représente les utilisateurs, <code>accounts</code> leurs comptes
                            courants ou d'épargne, et <code>transactions</code> les transferts entre ces comptes. Les
                            scénarios montrent comment une entrée mal traitée peut modifier la recherche d'un utilisateur,
                            élargir l'accès à des comptes ou faire apparaître des transactions qui ne devraient pas être
                            consultables.
                        </p>
                    </header>

                    <section class="study-method" aria-labelledby="method-title">
                        <h2 id="method-title">Méthode de travail</h2>
                        <ol>
                            <li>
                                <strong>Examiner</strong>
                                <span>Identifier l'entrée contrôlée et son chemin jusqu'à la requête.</span>
                            </li>
                            <li>
                                <strong>Expérimenter</strong>
                                <span>Comparer la même action dans les deux modes d'exécution.</span>
                            </li>
                            <li>
                                <strong>Valider</strong>
                                <span>Relier le résultat observé à la protection réellement appliquée.</span>
                            </li>
                        </ol>
                    </section>

                    <section class="course-outline" aria-labelledby="outline-title">
                        <div class="section-introduction">
                            <h2 id="outline-title">Plan du parcours</h2>
                            <p>Les sept modules initiaux sont suivis d'un scénario complet sur l'autorisation.</p>
                        </div>
                        <ol id="home-scenario-list"></ol>
                    </section>
                </section>

                <article class="lesson" id="lesson" hidden>
                    <header class="lesson-header">
                        <p class="lesson-kicker" id="lesson-kicker"></p>
                        <h1 id="lesson-title">Scénario de sécurité</h1>
                        <p class="lesson-intro" id="lesson-intro"></p>
                        <p class="lesson-detail" id="lesson-detail"></p>
                        <p class="learning-objective">
                            <strong>Objectif d'apprentissage :</strong>
                            <span id="lesson-objective"></span>
                        </p>
                        <p class="observation" id="lesson-observation"></p>
                    </header>

                    <div class="mobile-panel-tabs" role="tablist" aria-label="Zone affichée sur mobile">
                        <button id="lesson-code-tab" type="button" role="tab" aria-selected="true" aria-controls="lesson-code-panel" data-mobile-panel="code">Code</button>
                        <button id="lesson-input-tab" type="button" role="tab" aria-selected="false" aria-controls="lesson-input-panel" data-mobile-panel="input" tabindex="-1">
                            Entrées
                        </button>
                        <button id="lesson-output-tab" type="button" role="tab" aria-selected="false" aria-controls="lesson-output-panel" data-mobile-panel="output" tabindex="-1">
                            Résultat
                        </button>
                    </div>

                    <section class="lab" aria-label="Zone d'expérimentation" data-mobile-active="code">
                        <section class="code-panel" id="lesson-code-panel" role="tabpanel" aria-labelledby="lesson-code-tab code-title">
                            <div class="panel-heading code-heading">
                                <h2 id="code-title">Exemple PHP</h2>
                                <div class="mode-control">
                                    <span id="vulnerable-label">Vulnérable</span>
                                    <button
                                        class="mode-switch"
                                        id="mode-switch"
                                        type="button"
                                        role="switch"
                                        aria-checked="false"
                                        aria-labelledby="vulnerable-label secure-label"
                                    >
                                        <span class="switch-thumb"></span>
                                    </button>
                                    <span id="secure-label">Sécurisé</span>
                                </div>
                            </div>
                            <div class="code-viewport" tabindex="0" aria-label="Code de démonstration">
                                <ol class="code-lines" id="code-lines"></ol>
                            </div>
                        </section>

                        <section class="interaction-panel" aria-label="Action et résultat">
                            <section class="input-section" id="lesson-input-panel" role="tabpanel" aria-labelledby="lesson-input-tab input-title">
                                <div class="panel-heading">
                                    <h2 id="input-title">Entrées</h2>
                                </div>
                                <form id="scenario-form" novalidate>
                                    <div class="form-fields" id="form-fields"></div>
                                    <p class="form-error" id="form-error" role="alert"></p>
                                    <div class="form-actions">
                                        <button class="reset-button" id="reset-button" type="button">
                                            Réinitialiser les champs
                                        </button>
                                        <button class="execute-button" id="execute-button" type="submit">
                                            Exécuter
                                        </button>
                                    </div>
                                </form>
                            </section>

                            <section
                                class="output-section"
                                id="lesson-output-panel"
                                role="tabpanel"
                                aria-labelledby="lesson-output-tab output-title"
                                aria-live="polite"
                                aria-busy="false"
                            >
                                <div class="panel-heading output-heading">
                                    <h2 id="output-title">Résultat</h2>
                                    <div class="output-tools">
                                        <div class="output-tabs" role="tablist" aria-label="Format du résultat">
                                            <button
                                                class="output-tab is-active"
                                                id="sql-tab"
                                                type="button"
                                                role="tab"
                                                aria-selected="true"
                                                aria-controls="sql-output"
                                            >
                                                Résultat SQL
                                            </button>
                                            <button
                                                class="output-tab"
                                                id="json-tab"
                                                type="button"
                                                role="tab"
                                                aria-selected="false"
                                                aria-controls="json-output"
                                                tabindex="-1"
                                            >
                                                Réponse JSON
                                            </button>
                                        </div>
                                    </div>
                                </div>
                                <div class="output-placeholder" id="output-placeholder">
                                    Exécutez l'action pour obtenir les traces du scénario.
                                </div>
                                <div class="output-content" id="output-content" hidden>
                                    <dl class="execution-details">
                                        <div>
                                            <dt>Requête exécutée</dt>
                                            <dd><code id="output-query"></code></dd>
                                        </div>
                                        <div>
                                            <dt>Paramètres liés</dt>
                                            <dd><code id="output-parameters"></code></dd>
                                        </div>
                                        <div>
                                            <dt>Durée d'exécution</dt>
                                            <dd id="output-duration"></dd>
                                        </div>
                                        <div>
                                            <dt>Réponse HTTP</dt>
                                            <dd id="output-status"></dd>
                                        </div>
                                        <div>
                                            <dt>Exécution SQL</dt>
                                            <dd id="output-sql-status"></dd>
                                        </div>
                                        <div>
                                            <dt>Résultat applicatif</dt>
                                            <dd id="output-business-status"></dd>
                                        </div>
                                    </dl>
                                    <div
                                        class="result-region"
                                        id="sql-output"
                                        role="tabpanel"
                                        aria-labelledby="sql-tab"
                                    ></div>
                                    <div
                                        class="result-region"
                                        id="json-output"
                                        role="tabpanel"
                                        aria-labelledby="json-tab"
                                        hidden
                                    ></div>
                                </div>
                            </section>
                        </section>
                    </section>

                    <section class="interpretation" aria-labelledby="interpretation-title">
                        <h2 id="interpretation-title">Interprétation</h2>
                        <div id="interpretation-text"></div>
                    </section>
                </article>

                <article class="authorization-course" id="authorization-course" hidden></article>

                <nav class="scenario-pagination" id="scenario-pagination" aria-label="Navigation entre les scénarios" hidden>
                    <a class="scenario-pagination-link previous" id="previous-scenario" href="#home">
                        <span aria-hidden="true">←</span>
                        <span>Scénario précédent</span>
                    </a>
                    <a class="scenario-pagination-link next" id="next-scenario" href="#home">
                        <span>Scénario suivant</span>
                        <span aria-hidden="true">→</span>
                    </a>
                </nav>
            </main>
        </div>
    </body>
</html>
