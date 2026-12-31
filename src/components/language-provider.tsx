import { createContext, useContext, useEffect, useMemo, useState } from "react"
import type { ReactNode } from "react"

export type Language = "en" | "fr"

const STORAGE_KEY = "pos.language"

const french: Record<string, string> = {
  "Menu translations": "Traductions du menu",
  "What guests read when they choose another language.":
    "Ce que lisent les clients qui choisissent une autre langue.",
  "Could not load the translations.": "Impossible de charger les traductions.",
  "Could not save this translation.":
    "Impossible d’enregistrer cette traduction.",
  "New and changed text is translated automatically within a few minutes. Check anything about allergies. What you write here is never replaced.":
    "Les textes nouveaux ou modifiés sont traduits automatiquement en quelques minutes. Vérifiez tout ce qui concerne les allergies. Ce que vous écrivez ici n’est jamais remplacé.",
  "Automatic translation isn’t set up. Guests see the original text until you write a translation.":
    "La traduction automatique n’est pas configurée. Les clients voient le texte original tant que vous n’avez pas écrit de traduction.",
  "Use the automatic one": "Utiliser la version automatique",
  "Not translated yet": "Pas encore traduit",
  Yours: "La vôtre",
  "Search the menu": "Rechercher dans le menu",
  "Nothing on the menu matches.": "Rien dans le menu ne correspond.",
  Categories: "Catégories",
  Descriptions: "Descriptions",
  Options: "Options",
  "Loading more…": "Chargement de la suite…",
  "Could not load more items.": "Impossible de charger la suite.",
  "Load more": "Charger la suite",
  "You’re all caught up": "Vous avez tout vu",
  Filters: "Filtres",
  "Show results": "Afficher les résultats",
  Back: "Retour",
  "Kitchen stages": "Étapes en cuisine",
  "Workspace navigation": "Navigation de l’espace de travail",
  "Platform navigation": "Navigation de la plateforme",
  "Could not load sales digest.": "Impossible de charger le résumé des ventes.",
  "Open sales digest": "Ouvrir le résumé des ventes",
  "Review today's sales and email yesterday's digest.":
    "Consultez les ventes du jour et envoyez le résumé d’hier par e-mail.",
  "Previous cards": "Cartes précédentes",
  "Next cards": "Cartes suivantes",
  "View order": "Voir la commande",
  "Order notes": "Notes de commande",
  "This order is no longer active": "Cette commande n’est plus active",
  "It may have been completed or cancelled. Check order history for its latest details.":
    "Elle a peut-être été terminée ou annulée. Consultez l’historique pour connaître son état actuel.",
  Overview: "Vue d’ensemble",
  Orders: "Commandes",
  orders: "commandes",
  Kitchen: "Cuisine",
  "Order & Kitchen": "Commandes et cuisine",
  "Take orders": "Prendre les commandes",
  "Small team mode": "Mode petite équipe",
  "Everyone on the team takes orders, takes payment and runs the kitchen from one screen. Switch it off and each person goes back to their own roles.":
    "Toute l’équipe prend les commandes, encaisse et gère la cuisine depuis un seul écran. Désactivez-le et chacun retrouve ses propres rôles.",
  "Small team mode is on": "Le mode petite équipe est activé",
  "Small team mode is off": "Le mode petite équipe est désactivé",
  "Everyone now sells and cooks from one screen.":
    "Toute l’équipe vend et cuisine depuis un seul écran.",
  "Everyone is back to their own roles.":
    "Chacun a retrouvé ses propres rôles.",
  "Take payment": "Encaisser",
  "Complete without payment": "Terminer sans paiement",
  Till: "Caisse",
  Phone: "Téléphone",
  "Shift view": "Vue des services",
  "This shift": "Service en cours",
  "Past shifts": "Services passés",
  Performance: "Performance",
  Inventory: "Stock",
  Menu: "Carte",
  "Shift & cash": "Service et caisse",
  Team: "Équipe",
  Customers: "Clients",
  Settings: "Paramètres",
  Preferences: "Préférences",
  "Main navigation": "Navigation principale",
  "More navigation": "Autres sections",
  "Your workspace": "Votre espace de travail",
  "Tools for your role, all in one place.":
    "Les outils de votre rôle, réunis au même endroit.",
  "Workspace home": "Accueil de l’espace de travail",
  "Your account": "Votre compte",
  "Open your profile": "Ouvrir votre profil",
  "Your profile and workspace preferences.":
    "Votre profil et les préférences de votre espace de travail.",
  "Language & preferences": "Langue et préférences",
  Appearance: "Apparence",
  Light: "Clair",
  Dark: "Sombre",
  More: "Plus",
  Sell: "Vendre",
  History: "Historique",
  Language: "Langue",
  Close: "Fermer",
  "Close settings": "Fermer les paramètres",
  "Restaurant settings": "Paramètres du restaurant",
  "The logo appears on receipts, the sign-in screen, and the sidebar.":
    "Le logo apparaît sur les reçus, l’écran de connexion et le menu latéral.",
  Logo: "Logo",
  "JPEG, PNG, or WebP. Shown wherever the restaurant is identified.":
    "JPEG, PNG ou WebP. Affiché partout où le restaurant est identifié.",
  "Could not load restaurant details.":
    "Impossible de charger les détails du restaurant.",
  "Use JPEG, PNG, or WebP.": "Utilisez un fichier JPEG, PNG ou WebP.",
  "Could not upload logo.": "Impossible de téléverser le logo.",
  "QR menu cover photo": "Photo de couverture du menu QR",
  "Shown behind your name when guests scan a table or counter QR code. Use a wide photo of your space or a signature dish.":
    "Affichée derrière votre nom quand les clients scannent un code QR de table ou de comptoir. Utilisez une photo large de votre salle ou d’un plat phare.",
  "No cover photo yet": "Pas encore de photo de couverture",
  "Upload photo": "Téléverser une photo",
  Replace: "Remplacer",
  Remove: "Retirer",
  "Could not update the cover photo.":
    "Impossible de mettre à jour la photo de couverture.",
  "Uploading…": "Téléversement…",
  "Verifying…": "Vérification…",
  Change: "Modifier",
  "Only managers and owners can change branding.":
    "Seuls les responsables et les propriétaires peuvent modifier l’identité visuelle.",
  "Logo verified and live.": "Logo vérifié et publié.",
  "The name staff and guests see for this restaurant.":
    "Le nom du restaurant visible par l’équipe et les clients.",
  "Sign-in code": "Code de connexion",
  "Staff enter this code before choosing their name.":
    "L’équipe saisit ce code avant de choisir son nom.",
  "Currency and timezone": "Devise et fuseau horaire",
  "Prices are stored in pesewas and dated in the restaurant timezone.":
    "Les prix sont enregistrés en pesewas et les dates utilisent le fuseau horaire du restaurant.",
  "Sales digest email": "E-mail du résumé des ventes",
  "Yesterday's rollup is emailed here each morning after 05:15.":
    "Le récapitulatif de la veille est envoyé ici chaque matin après 5 h 15.",
  "Digest email saved.": "Adresse e-mail du résumé enregistrée.",
  "Could not save the digest email.":
    "Impossible d’enregistrer l’adresse e-mail du résumé.",
  "Saving…": "Enregistrement…",
  Save: "Enregistrer",
  "Ovaal is billed through Paystack. This is the plan on the restaurant, the last payment, and the next due date.":
    "L’abonnement Ovaal est facturé par Paystack. Consultez la formule du restaurant, le dernier paiement et la prochaine échéance.",
  "Mobile money contacts, and the Paystack account MoMo collections settle into.":
    "Contacts Mobile Money et compte Paystack sur lequel sont versés les paiements MoMo.",
  "Mobile money contacts": "Contacts Mobile Money",
  "Saved numbers across MTN, AirtelTigo and Telecel.":
    "Numéros enregistrés pour MTN, AirtelTigo et Telecel.",
  "Current plan": "Formule actuelle",
  "Not subscribed": "Aucun abonnement",
  "Choose a plan below to start billing.":
    "Choisissez une formule ci-dessous pour commencer la facturation.",
  None: "Aucun",
  "Past due": "En retard",
  "Last paid": "Dernier paiement",
  "Next payment": "Prochain paiement",
  "Choose a plan": "Choisir une formule",
  "Paystack charges this amount on the billing email below.":
    "Paystack facture ce montant à l’adresse e-mail de facturation ci-dessous.",
  "Billing email": "E-mail de facturation",
  "Opening Paystack…": "Ouverture de Paystack…",
  "Pay with Paystack": "Payer avec Paystack",
  month: "mois",
  quarter: "trimestre",
  year: "an",
  "Payment received. Your subscription is active.":
    "Paiement reçu. Votre abonnement est actif.",
  "Paystack has not confirmed this payment yet.":
    "Paystack n’a pas encore confirmé ce paiement.",
  "Only managers and owners can edit payout numbers.":
    "Seuls les responsables et les propriétaires peuvent modifier les numéros de versement.",
  Network: "Réseau",
  "Account name": "Nom du compte",
  "Mobile number": "Numéro mobile",
  "Add number": "Ajouter un numéro",
  "Saved mobile money contacts across MTN, AirtelTigo and Telecel. Configure the payment destination in Paystack settlement.":
    "Contacts Mobile Money enregistrés pour MTN, AirtelTigo et Telecel. Configurez le compte de destination dans les paramètres Paystack.",
  "Paystack account": "Compte Paystack",
  "Mobile money is charged on this restaurant's own Paystack account. Subaccounts are not used.":
    "Les paiements Mobile Money passent par le compte Paystack de ce restaurant. Aucun sous-compte n’est utilisé.",
  "Paystack secret key": "Clé secrète Paystack",
  "Checking Paystack…": "Vérification de Paystack…",
  "Connect account": "Connecter le compte",
  "Paystack account connected.": "Compte Paystack connecté.",
  "Could not connect that Paystack account":
    "Impossible de connecter ce compte Paystack",
  Connected: "Connecté",
  "key ending": "clé se terminant par",
  "Taken through Paystack": "Encaissé via Paystack",
  "Paystack stops unregistered (Starter) accounts at GHS 30,000. If yours is one, register your business with Paystack to keep taking mobile money. Registered accounts can ignore this.":
    "Paystack bloque les comptes non enregistrés (Starter) à 30 000 GHS. Si c’est votre cas, enregistrez votre entreprise auprès de Paystack pour continuer à accepter le mobile money. Les comptes enregistrés peuvent ignorer ce message.",
  "Couldn’t load the subscription.": "Impossible de charger l’abonnement.",
  "No subscription tiers are available yet.":
    "Aucune formule d’abonnement disponible pour le moment.",
  "Contact your platform administrator to configure a subscription tier.":
    "Contactez l’administrateur de la plateforme pour configurer une formule.",
  "Could not load payout numbers.":
    "Impossible de charger les numéros de versement.",
  "No payout numbers yet.": "Aucun numéro de versement pour le moment.",
  "Add a mobile money contact using the form above. Payment settlement is managed separately in Paystack settlement.":
    "Ajoutez un contact Mobile Money avec le formulaire ci-dessus. Le compte de versement se gère séparément dans Paystack.",
  "Could not load the Paystack account":
    "Impossible de charger le compte Paystack",
  "Choose how the workspace appears for you on this device.":
    "Choisissez l’affichage de votre espace de travail sur cet appareil.",
  "Choose the language for menus and workspace controls.":
    "Choisissez la langue des menus et des commandes de l’espace de travail.",
  General: "Général",
  Manage: "Gestion",
  Cashier: "Caissier",
  Manager: "Responsable",
  Owner: "Propriétaire",
  "Point of Sale": "Point de vente",
  "Expand sidebar": "Développer le menu latéral",
  "Collapse sidebar": "Réduire le menu latéral",
  Notifications: "Notifications",
  "Mark all as read": "Tout marquer comme lu",
  All: "Tout",
  Inbox: "Non lues",
  Archived: "Archivées",
  "Nothing here. Guests kept waiting, payment problems, low stock and other alerts show up here.":
    "Rien ici. Les clients qui attendent, les problèmes de paiement, les stocks bas et les autres alertes apparaissent ici.",
  Alerts: "Alertes",
  "Choose your alerts": "Choisir vos alertes",
  "Choose what you're told about while you work. This is only for you, on every device you sign in on. Security, billing and offline order conflicts always arrive.":
    "Choisissez ce dont vous êtes averti pendant le service. Ce choix ne vaut que pour vous, sur tous vos appareils. Les alertes de sécurité, de facturation et de conflits de commandes hors ligne arrivent toujours.",
  "Guests kept waiting": "Clients qui attendent",
  "A table called a waiter, asked for the bill or wants to pay cash, and nobody has answered.":
    "Une table a appelé un serveur, demandé l’addition ou veut payer en espèces, et personne n’a répondu.",
  "Payment problems": "Problèmes de paiement",
  "A payment failed, still isn't confirmed after 10 minutes, or needs a refund.":
    "Un paiement a échoué, n’est toujours pas confirmé après 10 minutes ou doit être remboursé.",
  "Low ratings": "Mauvaises notes",
  "A guest gave their visit 3 stars or fewer.":
    "Un client a donné 3 étoiles ou moins à sa visite.",
  "Kitchen screens offline": "Écrans de cuisine hors ligne",
  "An order needs a station whose screen has stopped responding.":
    "Une commande concerne un poste dont l’écran ne répond plus.",
  "An order is waiting, was missed or was cancelled.":
    "Une commande attend, a été manquée ou annulée.",
  "New paid QR orders": "Nouvelles commandes QR payées",
  "A walk-in guest ordered and paid from their phone.":
    "Un client de passage a commandé et payé depuis son téléphone.",
  "An item is at or below its reorder level.":
    "Un article a atteint son seuil de réapprovisionnement.",
  "Large voids and cash differences": "Grosses annulations et écarts de caisse",
  "A large order was voided, or counted cash didn't match at the end of a shift.":
    "Une grosse commande a été annulée, ou la caisse comptée ne correspondait pas en fin de service.",
  "Texts that didn't send": "SMS non envoyés",
  "A receipt, order-ready or payment text wasn't delivered.":
    "Un SMS de reçu, de commande prête ou de paiement n’a pas été remis.",
  "How long guests can wait": "Attente maximale des clients",
  "Managers are told when nobody answers a table in this time. This applies to the whole restaurant.":
    "Les responsables sont avertis si personne ne répond à une table dans ce délai. Ce réglage vaut pour tout le restaurant.",
  "Could not load your alerts": "Impossible de charger vos alertes",
  "Open profile menu": "Ouvrir le menu du profil",
  "Profile actions": "Actions du profil",
  "Open operations account menu": "Ouvrir le menu du compte opérations",
  "Light mode": "Mode clair",
  "Dark mode": "Mode sombre",
  "Log out": "Se déconnecter",
  Restaurants: "Restaurants",
  Restaurant: "Restaurant",
  Onboarding: "Intégration",
  Metrics: "Indicateurs",
  "Pilot health": "Santé des pilotes",
  Subscriptions: "Abonnements",
  Subscription: "Abonnement",
  Payouts: "Versements",
  "Audit log": "Journal d’audit",
  Directory: "Répertoire",
  Insights: "Analyses",
  Records: "Historique",
  Platform: "Plateforme",
  Operations: "Opérations",
  Search: "Rechercher",
  "Search…": "Rechercher…",
  "No results found.": "Aucun résultat.",
  "First page": "Première page",
  "Previous page": "Page précédente",
  "Next page": "Page suivante",
  "Last page": "Dernière page",
  "Table view": "Vue tableau",
  "Grid view": "Vue grille",
  Previous: "Précédent",
  Next: "Suivant",
  "Rows per page": "Lignes par page",
  "Unable to load results": "Impossible de charger les résultats",
  "Loading results…": "Chargement des résultats…",
  Loading: "Chargement",
  "Check again": "Vérifier à nouveau",
  "Try again": "Réessayer",
  "Trying again…": "Nouvel essai…",
  "Try again to load the latest data.":
    "Réessayez pour charger les dernières données.",
  "Good morning": "Bonjour",
  "Good afternoon": "Bon après-midi",
  "Good evening": "Bonsoir",
  "Here's what's happening in your restaurant right now.":
    "Voici ce qui se passe dans votre restaurant en ce moment.",
  "Search orders": "Rechercher des commandes",
  "Every ticket from the counter. Open a row to see what was ordered and how it was paid, or view its digital receipt.":
    "Chaque ticket de caisse. Ouvrez une ligne pour voir la commande et son paiement, ou consultez son reçu numérique.",
  "Search tickets, meals, or notes":
    "Rechercher un ticket, un plat ou une note",
  "Filter by status": "Filtrer par statut",
  "Filter by creator": "Filtrer par membre de l’équipe",
  "All statuses": "Tous les statuts",
  "All staff": "Toute l’équipe",
  "Created at": "Créée le",
  "Created by": "Créée par",
  "Orders could not be loaded.": "Impossible de charger les commandes.",
  "No orders on this page.": "Aucune commande sur cette page.",
  "No orders match these filters.":
    "Aucune commande ne correspond à ces filtres.",
  "No orders yet.": "Aucune commande pour le moment.",
  "Try another ticket, status, staff member, or date range.":
    "Essayez un autre ticket, statut, membre de l’équipe ou intervalle de dates.",
  "Tickets will appear here after they are placed.":
    "Les tickets apparaîtront ici après la prise de commande.",
  "View newest orders": "Voir les dernières commandes",
  "Close order": "Fermer la commande",
  "Delivery address": "Adresse de livraison",
  Subtotal: "Sous-total",
  Comp: "Offert",
  Discount: "Remise",
  "Kitchen tip": "Pourboire cuisine",
  "No payment due": "Aucun paiement dû",
  "View digital receipt": "Voir le reçu numérique",
  "Guest rating": "Avis du client",
  "Wait time": "Temps d’attente",
  Food: "Nourriture",
  Drinks: "Boissons",
  Shifts: "Services",
  Shift: "Service",
  Started: "Ouvert",
  Ended: "Fermé",
  "Still open": "Encore ouvert",
  "Shift details": "Détails du service",
  "Close dialog": "Fermer la fenêtre",
  "Every register sitting in the range. Open one to see its orders and revenue.":
    "Chaque service de caisse sur la période. Ouvrez-en un pour voir ses commandes et ses revenus.",
  "Search shifts": "Rechercher des services",
  Closed: "Fermé",
  Open: "Ouvert",
  Revenue: "Revenus",
  "No shifts match your search.":
    "Aucun service ne correspond à votre recherche.",
  "Try another date or status.": "Essayez une autre date ou un autre statut.",
  "Could not load shifts.": "Impossible de charger les services.",
  "No shifts in this range.": "Aucun service sur cette période.",
  "Choose a different date range to review previous shifts.":
    "Choisissez une autre période pour consulter les services précédents.",
  "Reset date range": "Réinitialiser la période",
  "Shift orders": "Commandes du service",
  "Search shift orders": "Rechercher dans les commandes du service",
  When: "Date",
  Paid: "Payé",
  Active: "Actif",
  Inactive: "Inactif",
  Suspended: "Suspendu",
  Allowed: "Autorisé",
  Stopped: "Arrêté",
  Pending: "En attente",
  Paused: "En pause",
  Expired: "Expiré",
  Balanced: "Équilibré",
  "Variance flagged": "Écart signalé",
  "No orders match your search.":
    "Aucune commande ne correspond à votre recherche.",
  "Try another ticket or status.": "Essayez un autre ticket ou statut.",
  "No orders on this shift.": "Aucune commande pour ce service.",
  "This shift has no recorded orders.":
    "Ce service ne comporte aucune commande enregistrée.",
  "Average ticket": "Ticket moyen",
  "Opening float": "Fond de caisse initial",
  "By payment method": "Par moyen de paiement",
  "By dining": "Par type de service",
  "Sales and operations for the selected dates, updated every minute.":
    "Ventes et opérations pour les dates sélectionnées, actualisées chaque minute.",
  "Contact details, order history, and the texts each customer got.":
    "Coordonnées, historique des commandes et SMS reçus par chaque client.",
  "Open the register, watch the current shift, and reconcile the cash drawer when you close.":
    "Ouvrez la caisse, suivez le service et rapprochez les espèces à la fermeture.",
  "Track what came in, what was used, and what remains. Orders reserve stock; preparation consumes it.":
    "Suivez les entrées, les utilisations et le stock restant. Les commandes réservent le stock ; la préparation le consomme.",
  "Add stock item": "Ajouter un article en stock",
  "Inventory sections": "Sections du stock",
  Stock: "Stock",
  "Meal recipes": "Recettes des plats",
  "Movement log": "Journal des mouvements",
  "Stock balance": "Solde du stock",
  "Count review required": "Comptage à vérifier",
  "Low stock": "Stock bas",
  "In stock": "En stock",
  "Available now": "Disponible maintenant",
  Available: "Disponible",
  Reserved: "Réservé",
  "Reorder point": "Seuil de réapprovisionnement",
  "Physical count needs review": "Le comptage physique doit être vérifié",
  of: "sur",
  "on hand": "en stock",
  "above reorder point": "au-dessus du seuil",
  "below reorder point": "en dessous du seuil",
  Receive: "Réceptionner",
  Waste: "Perte",
  Count: "Compter",
  "Movement history": "Historique des mouvements",
  "Inventory movement history": "Historique des mouvements de stock",
  "When / who": "Date / auteur",
  "Stock / action": "Stock / action",
  Quantity: "Quantité",
  "On-hand change": "Variation du stock",
  "Reserved change": "Variation des réservations",
  "Reference / explanation": "Référence / explication",
  "Analytics categories": "Catégories d’analyse",
  "QR ordering": "Commande QR",
  "All areas": "Toutes les zones",
  "All tables": "Toutes les tables",
  "Table or counter": "Table ou comptoir",
  Staff: "Personnel",
  Taxes: "Taxes",
  "Choose your business profile. Tax is calculated automatically on new orders.":
    "Choisissez le profil de votre entreprise. La taxe est calculée automatiquement sur les nouvelles commandes.",
  Discounts: "Remises",
  "Create a draft, reveal the ticket, then activate it for the cashier.":
    "Créez un brouillon, affichez le ticket, puis activez-le pour la caisse.",
  "Add the people who use this till. Each person chooses a PIN the first time they sign in.":
    "Ajoutez les personnes qui utilisent cette caisse. Chacune choisit un code PIN lors de sa première connexion.",
  "Import a menu": "Importer un menu",
  "Upload your menu, then check it before anything is saved.":
    "Envoyez votre menu, puis vérifiez-le avant tout enregistrement.",
  "Check every item. Nothing is saved until you choose Save to menu.":
    "Vérifiez chaque article. Rien n’est enregistré avant que vous choisissiez Enregistrer dans le menu.",
  "A CSV or Excel sheet, a PDF, or a clear photo of a printed menu.":
    "Une feuille CSV ou Excel, un PDF ou une photo nette d’un menu imprimé.",
  "A CSV or Excel (.xlsx) sheet.": "Une feuille CSV ou Excel (.xlsx).",
  "Choose a file": "Choisir un fichier",
  "Choose another file": "Choisir un autre fichier",
  "Menu file": "Fichier du menu",
  "Reading your menu. A long PDF or photo can take a few minutes.":
    "Lecture de votre menu. Un long PDF ou une photo peut prendre quelques minutes.",
  "Reading PDFs and photos isn’t set up yet, so use a spreadsheet for now.":
    "La lecture des PDF et des photos n’est pas encore configurée ; utilisez une feuille de calcul pour le moment.",
  "Download the spreadsheet template":
    "Télécharger le modèle de feuille de calcul",
  "In the Options column, write choices like this: Size (choose 1): Regular, Large +15; Extras (up to 3): Egg +5, Chicken +20":
    "Dans la colonne Options, écrivez les choix ainsi : Size (choose 1): Regular, Large +15; Extras (up to 3): Egg +5, Chicken +20",
  "Items already on your menu are updated, not added twice. Items not listed here stay as they are.":
    "Les articles déjà au menu sont mis à jour, pas ajoutés en double. Les articles absents de cette liste ne changent pas.",
  "Show all items": "Afficher tous les articles",
  "Show only items to fix": "Afficher seulement les articles à corriger",
  "Leave without saving? Your changes will be lost.":
    "Quitter sans enregistrer ? Vos modifications seront perdues.",
  "Keep reviewing": "Continuer la vérification",
  "Discard import": "Abandonner l’importation",
  "New items:": "Nouveaux articles :",
  "Updates:": "Mises à jour :",
  "To fix:": "À corriger :",
  "Save to menu": "Enregistrer dans le menu",
  "Menu imported": "Menu importé",
  "Added:": "Ajoutés :",
  "Updated:": "Mis à jour :",
  "Unchanged:": "Inchangés :",
  "Item name": "Nom de l’article",
  "Unnamed item": "Article sans nom",
  Category: "Catégorie",
  "Price in cedis": "Prix en cedis",
  Description: "Description",
  "Leave out": "Ne pas importer",
  "New item": "Nouvel article",
  "Updates existing item": "Met à jour un article existant",
  "Price now:": "Prix actuel :",
  "Moves from:": "Déplacé depuis :",
  "Currently unavailable": "Actuellement indisponible",
  "Go to the first problem": "Aller au premier problème",
  "New category: it will appear for every restaurant on Ovaal.":
    "Nouvelle catégorie : elle apparaîtra pour tous les restaurants sur Ovaal.",
  "On this item now, and switched off when you save:":
    "Actuellement sur cet article, et désactivé à l’enregistrement :",
  "PDFs and photos are sent to Anthropic, an outside AI company, to be read. Spreadsheets are not.":
    "Les PDF et les photos sont envoyés à Anthropic, une société d’IA externe, pour être lus. Pas les feuilles de calcul.",
  "Enter the extra price of each choice in cedis, or 0 if it’s free.":
    "Saisissez le supplément de chaque choix en cedis, ou 0 s’il est gratuit.",
  "A choice group name is longer than 120 characters.":
    "Le nom d’un groupe de choix dépasse 120 caractères.",
  "A choice group name can’t start with =, +, - or @.":
    "Le nom d’un groupe de choix ne peut pas commencer par =, +, - ou @.",
  "A choice group can have up to 30 choices.":
    "Un groupe peut contenir jusqu’à 30 choix.",
  "A choice name is longer than 120 characters.":
    "Le nom d’un choix dépasse 120 caractères.",
  "A choice name can’t start with =, +, - or @.":
    "Le nom d’un choix ne peut pas commencer par =, +, - ou @.",
  "The category is longer than 120 characters.":
    "La catégorie dépasse 120 caractères.",
  "The category can’t start with =, +, - or @.":
    "La catégorie ne peut pas commencer par =, +, - ou @.",
  "The item name is longer than 160 characters.":
    "Le nom de l’article dépasse 160 caractères.",
  "The item name can’t start with =, +, - or @.":
    "Le nom de l’article ne peut pas commencer par =, +, - ou @.",
  "The description is longer than 1000 characters.":
    "La description dépasse 1000 caractères.",
  "The description can’t start with =, +, - or @.":
    "La description ne peut pas commencer par =, +, - ou @.",
  "The price is too high.": "Le prix est trop élevé.",
  "An item can have up to 10 choice groups.":
    "Un article peut avoir jusqu’à 10 groupes de choix.",
  Choices: "Choix",
  "Choice group": "Groupe de choix",
  "Choice group name": "Nom du groupe de choix",
  "Pick at least": "Au moins",
  "and at most": "et au plus",
  "Remove choice group": "Supprimer le groupe de choix",
  "Choice name": "Nom du choix",
  "Extra price in cedis": "Supplément en cedis",
  "Remove choice": "Supprimer le choix",
  "Add choice": "Ajouter un choix",
  "Add choice group": "Ajouter un groupe de choix",
  "The choices already on this item will be kept.":
    "Les choix actuels de cet article seront conservés.",
  "Choose a category.": "Choisissez une catégorie.",
  "Enter the item name.": "Saisissez le nom de l’article.",
  "Enter the price in cedis, such as 45.00.":
    "Saisissez le prix en cedis, par exemple 45.00.",
  "This item is listed twice in the same category.":
    "Cet article figure deux fois dans la même catégorie.",
  "Two choice groups have the same name.":
    "Deux groupes de choix portent le même nom.",
  "Name every choice group.": "Nommez chaque groupe de choix.",
  "Each choice group needs at least one choice.":
    "Chaque groupe doit contenir au moins un choix.",
  "Name every choice.": "Nommez chaque choix.",
  "A choice group lists the same choice twice.":
    "Un groupe contient deux fois le même choix.",
  "Check how many choices customers can pick.":
    "Vérifiez combien de choix les clients peuvent faire.",
  "Build categories, items, modifier choices, and availability.":
    "Créez des catégories, des articles, des options et gérez leur disponibilité.",
  Counter: "Caisse",
  Favourite: "Favori",
  "Offer with this order": "À proposer avec cette commande",
  "Hide suggestions": "Masquer les suggestions",
  "Checking points…": "Vérification des points…",
  "Points can't be checked right now. The order still works.":
    "Impossible de vérifier les points pour le moment. La commande fonctionne quand même.",
  "Customer wants to collect points.": "Le client veut cumuler des points.",
  "Points from this order:": "Points pour cette commande :",
  "They have to agree to messages on this number first.":
    "Il doit d’abord accepter les messages sur ce numéro.",
  Points: "Points",
  points: "points",
  Use: "Utiliser",
  "once paid": "une fois payée",
  "more for": "de plus pour",
  "Loyalty points": "Points de fidélité",
  "Collect points": "Cumul de points",
  "Build the bag, then take cash or send a MoMo prompt.":
    "Préparez le panier, puis encaissez en espèces ou envoyez une demande MoMo.",
  Bag: "Panier",
  "Live orders": "Commandes en direct",
  "Live kitchen": "Cuisine en direct",
  "Order status": "Statut des commandes",
  "Kitchen display": "Écran de cuisine",
  "See each ticket move from new, to preparing, to ready.":
    "Suivez chaque ticket, de nouveau à en préparation puis prêt.",
  "Track incoming orders in real time and move every ticket through a clear, one-way cooking flow.":
    "Suivez les commandes entrantes en temps réel et faites avancer chaque ticket dans les étapes de préparation.",
  "Add new staff": "Ajouter un membre du personnel",
  "Search staff by name": "Rechercher un membre du personnel",
  "Filter by role": "Filtrer par rôle",
  "All roles": "Tous les rôles",
  Name: "Nom",
  Role: "Rôle",
  Actions: "Actions",
  "Manage custom tax rates": "Gérer les taux de taxe personnalisés",
  "Create tax": "Créer une taxe",
  Rate: "Taux",
  Applied: "Application",
  "Create discount": "Créer une remise",
  Schedule: "Période",
  Value: "Valeur",
  Code: "Code",
  Uses: "Utilisations",
  "Search tax rates": "Rechercher des taux de taxe",
  "Search discounts": "Rechercher des remises",
  Cash: "Espèces",
  "Mobile money": "Argent mobile",
  Transfer: "Virement",
  Refund: "Remboursement",
  " (included)": " (incluse)",
  "Filter by date range": "Filtrer par intervalle de dates",
  "Select a range": "Choisir un intervalle",
  "Clear date filter": "Effacer le filtre de dates",
  Today: "Aujourd’hui",
  "Last 7 days": "7 derniers jours",
  "Last 30 days": "30 derniers jours",
  "Month to date": "Depuis le début du mois",
  "Year to date": "Depuis le début de l’année",
  "Last 3 months": "3 derniers mois",
  "Last 12 months": "12 derniers mois",
  Cancel: "Annuler",
  Apply: "Appliquer",
  "Starting shift…": "Ouverture du service…",
  "The shift could not be started. Please try again.":
    "Impossible d’ouvrir le service. Veuillez réessayer.",
  "Start shift": "Ouvrir le service",
  "View orders": "Voir les commandes",
  "Shift is open": "Le service est ouvert",
  "Today's net revenue": "Revenu net du jour",
  "Today's orders": "Commandes du jour",
  "Active orders": "Commandes actives",
  "In preparation": "En préparation",
  "Ready to serve": "Prêtes à servir",
  "Today at a glance": "Aujourd’hui en bref",
  "We couldn’t load live operations":
    "Impossible de charger l’activité en direct",
  "Check your connection, then try loading the latest shift and order activity again.":
    "Vérifiez votre connexion, puis rechargez les dernières activités du service et des commandes.",
  "Live progress from counter to kitchen.":
    "Suivi en direct de la caisse à la cuisine.",
  "No matching orders": "Aucune commande correspondante",
  "No active orders": "Aucune commande active",
  "Just now": "À l’instant",
  "Try a different order number or item name.":
    "Essayez un autre numéro de commande ou nom de plat.",
  "New orders will appear here as soon as service begins.":
    "Les nouvelles commandes apparaîtront ici dès le début du service.",
  "Clear search": "Effacer la recherche",
  Ticket: "Ticket",
  Opened: "Ouverture",
  Dining: "Service",
  Items: "Articles",
  Status: "Statut",
  Payment: "Paiement",
  Total: "Total",
  Unpaid: "Impayée",
  "Paid (manual)": "Payé (manuel)",
  "MoMo · Paid (manual)": "MoMo · Payé (manuel)",
  "MoMo to our number": "MoMo sur notre numéro",
  "Last 4 characters of the transaction ID (optional)":
    "4 derniers caractères de l’ID de transaction (facultatif)",
  "has arrived on the restaurant’s number.":
    "est bien arrivé sur le numéro du restaurant.",
  "The order will show as Paid (manual), because no provider confirms it.":
    "La commande s’affichera « Payé (manuel) », car aucun opérateur ne la confirme.",
  "Choose the network the money came from.":
    "Choisissez le réseau d’où vient l’argent.",
  "Enter the last 4 characters of the transaction ID, or leave it empty.":
    "Saisissez les 4 derniers caractères de l’ID de transaction, ou laissez vide.",
  "Transaction ID ends in": "ID de transaction finissant par",
  "Recorded at": "Enregistrée le",
  "Recorded by": "Enregistrée par",
  "after refunds": "après remboursements",
  "Not in the drawer": "Hors du tiroir-caisse",
  "Check these against your MoMo and bank messages. Don’t count them as cash.":
    "Vérifiez ces montants avec vos messages MoMo et bancaires. Ne les comptez pas en espèces.",
  refunded: "remboursés",
  "Awaiting payment": "En attente de paiement",
  Refunded: "Remboursée",
  Reference: "Référence",
  Amount: "Montant",
  "Try again in a moment.": "Réessayez dans un instant.",
  "Filter by payment": "Filtrer par paiement",
  "All payments": "Tous les paiements",
  "Transaction ID": "ID de transaction",
  "Paid at": "Payée le",
  "Paid from": "Payée depuis",
  "Mobile money payment": "Paiement mobile money",
  "Check payment": "Vérifier le paiement",
  "Payment received": "Paiement reçu",
  "The payment failed": "Le paiement a échoué",
  "No payment yet": "Pas encore de paiement",
  "The provider has not confirmed a payment.":
    "L’opérateur n’a confirmé aucun paiement.",
  "Couldn’t check the payment": "Impossible de vérifier le paiement",
  Order: "Commande",
  "Payments received": "Paiements reçus",
  "Loading…": "Chargement…",
  "Dismiss payment alert": "Fermer l’alerte de paiement",
  "Google reviews": "Avis Google",
  "After rating their visit, guests get a button to review you on Google. Everyone who rates sees it, because Google doesn't allow asking only happy guests.":
    "Après avoir noté leur visite, les clients voient un bouton pour vous laisser un avis sur Google. Tous ceux qui notent le voient, car Google interdit de ne solliciter que les clients satisfaits.",
  "Google review link": "Lien d’avis Google",
  "In your Google Business Profile, choose Read reviews, then Get more reviews, and copy the link.":
    "Dans votre fiche d’établissement Google, choisissez Lire les avis, puis Obtenir plus d’avis, et copiez le lien.",
  "Try the link": "Tester le lien",
  "Stop asking": "Ne plus demander",
  "Google review link saved": "Lien d’avis Google enregistré",
  "Guests are no longer asked for a Google review":
    "Les clients ne sont plus invités à laisser un avis Google",
  "Could not load the Google review link.":
    "Impossible de charger le lien d’avis Google.",
  "Order-ready text": "SMS de commande prête",
  "The SMS customers get when their order is ready, if they gave their number for updates. Your restaurant's name is always included.":
    "Le SMS que les clients reçoivent quand leur commande est prête, s’ils ont donné leur numéro pour être prévenus. Le nom de votre restaurant y figure toujours.",
  "Could not load the order-ready text.":
    "Impossible de charger le SMS de commande prête.",
  "Order-ready text saved": "SMS de commande prête enregistré",
  "Customer's first name": "Prénom du client",
  "Order number": "Numéro de commande",
  From: "De",
  "Sent as 1 text.": "Envoyé en 1 SMS.",
  "Texts used for each customer:": "SMS utilisés pour chaque client :",
  "Emoji and some special letters leave less room in each text.":
    "Les emojis et certaines lettres spéciales laissent moins de place dans chaque SMS.",
  "To send from your restaurant's own name, ask the Ovaal team to register it.":
    "Pour envoyer depuis le nom de votre restaurant, demandez à l’équipe Ovaal de l’enregistrer.",
  "Use the standard text": "Utiliser le texte standard",
  "Include {order}, so customers know which order is ready.":
    "Ajoutez {order}, pour que les clients sachent quelle commande est prête.",
  "Only {name} and {order} can go in curly brackets.":
    "Seuls {name} et {order} peuvent être entre accolades.",
  "Payment texts": "SMS de paiement",
  "Get an SMS when a mobile money or QR payment is confirmed. Texts cost money: each person on the list gets one for every payment at or above the minimum.":
    "Recevez un SMS quand un paiement mobile money ou QR est confirmé. Les SMS sont payants : chaque personne de la liste en reçoit un pour chaque paiement égal ou supérieur au minimum.",
  "Could not load payment texts.": "Impossible de charger les SMS de paiement.",
  "Who gets a text": "Qui reçoit un SMS",
  "Add person": "Ajouter une personne",
  "Minimum payment (GHS)": "Paiement minimum (GHS)",
  "Leave empty to be texted about every payment.":
    "Laissez vide pour recevoir un SMS à chaque paiement.",
  "Payment texts saved": "SMS de paiement enregistrés",
  "Enter the minimum in cedis, for example 50 or 50.00.":
    "Saisissez le minimum en cedis, par exemple 50 ou 50.00.",
  "Add at least one person to text.":
    "Ajoutez au moins une personne à prévenir.",
  "That number is already on the list.": "Ce numéro est déjà dans la liste.",
  "Enter a Ghana mobile number, for example 024 123 4567.":
    "Saisissez un numéro mobile ghanéen, par exemple 024 123 4567.",
  Tip: "Pourboire",
  Note: "Note",
  live: "en cours",
  stale: "anciennes",
  Live: "En cours",
  Stale: "Anciennes",
  "Order age": "Ancienneté des commandes",
  "Not updated for over 24 hours. Complete or void these orders; a shift can't close while its orders are still active.":
    "Sans mise à jour depuis plus de 24 heures. Terminez ou annulez ces commandes ; un service ne peut pas être clôturé tant que ses commandes sont actives.",
  "Sales by payment method": "Ventes par moyen de paiement",
  "How today's settled sales were collected.":
    "Répartition des ventes encaissées aujourd’hui.",
  "Could not load payment totals.":
    "Impossible de charger les totaux des paiements.",
  "Retrying…": "Nouvel essai…",
  "Dine-In": "Sur place",
  Pickup: "À emporter",
  Delivery: "Livraison",
  New: "Nouvelle",
  Preparing: "En préparation",
  Ready: "Prête",
  Completed: "Terminée",
  Cancelled: "Annulée",
  "Sales digest": "Résumé des ventes",
  "Preparing today's snapshot": "Préparation du bilan du jour",
  "Email yesterday's digest": "Envoyer le résumé d’hier",
  "Sending…": "Envoi…",
  "The digest could not be emailed. Please try again.":
    "Le résumé n’a pas pu être envoyé. Veuillez réessayer.",
  "Digest emailed.": "Résumé envoyé par e-mail.",
  "Digest prepared; email delivery is not configured.":
    "Résumé prêt ; l’envoi par e-mail n’est pas configuré.",
  "Digest email is unavailable. Check the recipient in settings.":
    "L’envoi du résumé est indisponible. Vérifiez le destinataire dans les paramètres.",
  // Phone voice (voice cloning)
  "Phone voice": "Voix téléphonique",
  "Clone a team member's voice for the phone ordering agent.":
    "Clonez la voix d’un membre de l’équipe pour l’agent de commande téléphonique.",
  "Record a new voice": "Enregistrer une nouvelle voix",
  "Voice cloning is not available": "Le clonage de voix n’est pas disponible",
  "Voice cloning is not available for this restaurant. Contact support.":
    "Le clonage de voix n’est pas disponible pour ce restaurant. Contactez l’assistance.",
  "Could not load your voices": "Impossible de charger vos voix",
  "Voice library": "Bibliothèque de voix",
  "Voices cloned for this restaurant. Only your team sees them.":
    "Voix clonées pour ce restaurant. Seule votre équipe les voit.",
  "No cloned voices yet": "Aucune voix clonée pour le moment",
  "Record 1–2 minutes of speech to create one.":
    "Enregistrez 1 à 2 minutes de parole pour en créer une.",
  "Phone voice updated": "Voix téléphonique mise à jour",
  "Changes apply from the next call.":
    "Les changements s’appliquent à partir du prochain appel.",
  "Could not change the phone voice":
    "Impossible de changer la voix téléphonique",
  "Phone agent voice": "Voix de l’agent téléphonique",
  "No phone agent is linked to this restaurant yet. You can still record voices; contact support to connect your phone line.":
    "Aucun agent téléphonique n’est encore lié à ce restaurant. Vous pouvez enregistrer des voix ; contactez l’assistance pour connecter votre ligne.",
  "Use platform default": "Utiliser la voix par défaut",
  "Cloned voice": "Voix clonée",
  cloned: "clonée",
  "Platform default": "Voix par défaut",
  "Voice:": "Voix :",
  "Changes apply from the next call. Calls in progress keep their current voice.":
    "Les changements s’appliquent au prochain appel. Les appels en cours gardent leur voix actuelle.",
  "Change voice": "Changer de voix",
  "Change PIN": "Changer le code PIN",
  "Sign-in PIN": "Code PIN de connexion",
  "Change the four-digit PIN you use to sign in and approve actions.":
    "Changez le code PIN à quatre chiffres que vous utilisez pour vous connecter et approuver des actions.",
  "Your PIN was changed.": "Votre code PIN a été modifié.",
  "Play sample": "Écouter un extrait",
  "The assigned voice is no longer usable; calls are using the default voice.":
    "La voix attribuée n’est plus utilisable ; les appels utilisent la voix par défaut.",
  "Could not play a sample": "Impossible de lire l’extrait",
  "Voice is ready": "La voix est prête",
  "Status checked": "Statut vérifié",
  "Could not check the status": "Impossible de vérifier le statut",
  "Voice deleted": "Voix supprimée",
  "On phone agent": "Sur l’agent téléphonique",
  "Waiting for the voice provider to verify it. Contact support, then check its status.":
    "En attente de vérification par le fournisseur. Contactez l’assistance, puis vérifiez son statut.",
  "Use on phone agent": "Utiliser sur l’agent",
  "Checking…": "Vérification…",
  "Check status": "Vérifier le statut",
  Delete: "Supprimer",
  "Switch the phone agent to another voice first.":
    "Attribuez d’abord une autre voix à l’agent téléphonique.",
  "Delete this voice?": "Supprimer cette voix ?",
  "Deleting…": "Suppression…",
  "Delete voice": "Supprimer la voix",
  "This permanently deletes the voice, including at the voice provider. It cannot be undone. Agents using it must be switched to another voice first.":
    "Cette action supprime définitivement la voix, y compris chez le fournisseur. Elle est irréversible. Les agents qui l’utilisent doivent d’abord changer de voix.",
  "Creating…": "Création…",
  "Verification required": "Vérification requise",
  Failed: "Échec",
  Disabled: "Désactivée",
  "Step 1 of 3 · Confirm the speaker has agreed.":
    "Étape 1 sur 3 · Confirmez l’accord de la personne.",
  "Step 2 of 3 · Record 1–2 minutes of natural speech.":
    "Étape 2 sur 3 · Enregistrez 1 à 2 minutes de parole naturelle.",
  "Step 3 of 3 · Name the voice for your library.":
    "Étape 3 sur 3 · Nommez la voix pour votre bibliothèque.",
  "Creating voice": "Création de la voix",
  "This can take up to 2 minutes. Keep this window open.":
    "Cela peut prendre jusqu’à 2 minutes. Gardez cette fenêtre ouverte.",
  "Voice created": "Voix créée",
  "Your new voice is saved.": "Votre nouvelle voix est enregistrée.",
  Done: "Terminé",
  "Use on the phone agent": "Utiliser sur l’agent téléphonique",
  Continue: "Continuer",
  "Creating voice…": "Création de la voix…",
  "Create voice": "Créer la voix",
  "The speaker has agreed to have their voice cloned for use on this restaurant's phone line.":
    "La personne a accepté que sa voix soit clonée pour la ligne téléphonique de ce restaurant.",
  "Confirm the speaker's consent to continue.":
    "Confirmez le consentement de la personne pour continuer.",
  "How was consent recorded?": "Comment le consentement a-t-il été recueilli ?",
  "e.g. Ama Mensah, signed consent form on 12 Nov, kept in the staff folder":
    "ex. Ama Mensah, formulaire signé le 12 nov., rangé dans le dossier du personnel",
  "Who agreed, when, and where the record is kept.":
    "Qui a accepté, quand, et où la preuve est conservée.",
  "Describe who consented and how.": "Indiquez qui a consenti et comment.",
  "One speaker only, with no music or other voices nearby.":
    "Une seule personne, sans musique ni autres voix à proximité.",
  "Speak at a normal pace in natural sentences.":
    "Parlez à un rythme normal, avec des phrases naturelles.",
  "Introduce yourself, describe a typical working day, and read a few menu items.":
    "Présentez-vous, décrivez une journée de travail type et lisez quelques plats du menu.",
  "Re-record rather than trim a take that went wrong.":
    "Réenregistrez plutôt que de couper une prise ratée.",
  "This browser cannot record audio. Open the dashboard in a current version of Chrome, Edge, or Safari.":
    "Ce navigateur ne peut pas enregistrer de son. Ouvrez le tableau de bord dans une version récente de Chrome, Edge ou Safari.",
  "Stop recording": "Arrêter l’enregistrement",
  "Record another take": "Enregistrer une autre prise",
  "Start recording": "Commencer l’enregistrement",
  "Allow microphone access in your browser, then try again.":
    "Autorisez l’accès au micro dans votre navigateur, puis réessayez.",
  "Record at least 20 seconds. About a minute gives the best result.":
    "Enregistrez au moins 20 secondes. Environ une minute donne le meilleur résultat.",
  "Enough to continue. A minute or more sounds more natural.":
    "Suffisant pour continuer. Une minute ou plus sonne plus naturel.",
  "Great length. You can continue.": "Bonne durée. Vous pouvez continuer.",
  Takes: "Prises",
  Take: "Prise",
  "Delete take": "Supprimer la prise",
  "Record at least one take.": "Enregistrez au moins une prise.",
  "Record at least 20 seconds of speech in total.":
    "Enregistrez au moins 20 secondes de parole au total.",
  "That recording is too large; send less than 20 MB in total.":
    "Cet enregistrement est trop volumineux ; envoyez moins de 20 Mo au total.",
  "Voice name": "Nom de la voix",
  "e.g. Mama Ama": "ex. Mama Ama",
  "Give the voice a name.": "Donnez un nom à la voix.",
  "Description (optional)": "Description (facultatif)",
  "Reduce background noise": "Réduire le bruit de fond",
  "Uploading recordings…": "Envoi des enregistrements…",
  "Creating the voice. This can take up to 2 minutes.":
    "Création de la voix. Cela peut prendre jusqu’à 2 minutes.",
  "The voice is ready. Use it on the phone agent, then play a sample to hear it.":
    "La voix est prête. Utilisez-la sur l’agent téléphonique, puis écoutez un extrait.",
  "The voice provider needs to verify this voice before it can be used. Contact support, and use Check status later to see if it is ready.":
    "Le fournisseur doit vérifier cette voix avant qu’elle soit utilisable. Contactez l’assistance, puis utilisez « Vérifier le statut » plus tard.",
  "This voice cannot be used yet. Check its status in the library.":
    "Cette voix n’est pas encore utilisable. Vérifiez son statut dans la bibliothèque.",
  "See every table, who needs help and what is left to pay.":
    "Voyez chaque table, qui a besoin d’aide et ce qu’il reste à payer.",
  "Tables view": "Affichage des tables",
  Floor: "Salle",
  List: "Liste",
  "Edit floor plan": "Modifier le plan de salle",
  "No tables yet": "Aucune table pour le moment",
  "Add your tables and their QR codes in Settings, then lay them out here.":
    "Ajoutez vos tables et leurs codes QR dans les paramètres, puis disposez-les ici.",
  "Add tables": "Ajouter des tables",
  "Could not load tables": "Impossible de charger les tables",
  Areas: "Zones",
  Area: "Zone",
  "Main floor": "Salle principale",
  "Floor plan": "Plan de salle",
  "Not on the floor plan yet": "Pas encore sur le plan",
  "to pay": "à payer",
  "1 payment": "1 paiement",
  "Left to pay": "Reste à payer",
  "Print bill": "Imprimer l’addition",
  "Print receipt": "Imprimer le reçu",
  "Scan to pay this bill": "Scannez pour payer cette addition",
  "QR code to pay this bill": "QR code pour payer cette addition",
  "Show or print the bill": "Afficher ou imprimer l’addition",
  "Guests scan the code to pay this order by phone.":
    "Les clients scannent le code pour payer cette commande par téléphone.",
  "Your digital copy, ready to view or print.":
    "Votre copie numérique, prête à consulter ou à imprimer.",
  "Could not load what is left to pay.":
    "Impossible de charger le reste à payer.",
  "This order is already paid.": "Cette commande est déjà réglée.",
  "Added by": "Ajoutée par",
  "a guest": "un client",
  Regular: "Habitué",
  visits: "visites",
  likes: "aime",
  "Everything left on the tab": "Tout ce qui reste à payer",
  "The bill changed. Left to pay now": "L’addition a changé. Reste à payer",
  "This table is already paid.": "Cette table est déjà réglée.",
  "Use the new amount": "Utiliser le nouveau montant",
  "has arrived in the account.": "est arrivé sur le compte.",
  "Enter at least": "Saisissez au moins",
  "Change due": "Monnaie à rendre",
  "Cash received (GHS)": "Espèces reçues (GHS)",
  "Payment method": "Moyen de paiement",
  "MoMo prompt": "Demande MoMo",
  "QR code": "Code QR",
  "How much": "Combien",
  "All of it": "La totalité",
  "Part of it": "Une partie",
  "Amount to pay (GHS)": "Montant à payer (GHS)",
  "Enter an amount up to": "Saisissez un montant jusqu’à",
  "MoMo network": "Réseau MoMo",
  "Enter the guest’s MoMo number.": "Saisissez le numéro MoMo du client.",
  "The guest types their card details on their own phone, or on this one.":
    "Le client saisit sa carte sur son téléphone, ou sur celui-ci.",
  "The guest scans a code on this phone, then pays by MoMo or card.":
    "Le client scanne un code sur ce téléphone, puis paie par MoMo ou par carte.",
  "Send prompt": "Envoyer la demande",
  "Get card payment page": "Ouvrir le paiement par carte",
  "Show QR code": "Afficher le code QR",
  "Waiting for": "En attente de",
  "was not paid.": "n’a pas été payé.",
  "Can’t reach the server. Still checking…":
    "Serveur injoignable. Vérification en cours…",
  "The guest was texted a code. Ask for it.":
    "Le client a reçu un code par SMS. Demandez-le.",
  "Ask the guest to scan this with their camera and pay.":
    "Demandez au client de scanner ce code et de payer.",
  "Ask the guest to approve the prompt on their phone.":
    "Demandez au client d’approuver la demande sur son téléphone.",
  "That code was not accepted. Ask the guest to check it.":
    "Ce code a été refusé. Demandez au client de le vérifier.",
  "Send code": "Envoyer le code",
  "One-time code": "Code à usage unique",
  "Open the payment page on this phone":
    "Ouvrir la page de paiement sur ce téléphone",
  "Cancel this payment": "Annuler ce paiement",
  "QR code to pay": "Code QR pour payer",
  "By staff member": "Par membre du personnel",
  "Paid by guests themselves": "Payé par les clients eux-mêmes",
  "Leave empty if they paid the exact amount.":
    "Laissez vide si le montant est exact.",
  QR: "QR",
  payments: "paiements",
  Waiter: "Serveur",
  Bill: "Addition",
  Cooking: "En cuisine",
  Free: "Libre",
  "Until I turn it back on": "Jusqu’à ce que je la réactive",
  "For 1 hour": "Pendant 1 heure",
  "For 2 hours": "Pendant 2 heures",
  "Until a set time": "Jusqu’à une heure précise",
  "Turned off": "Désactivée",
  "Back on": "Réactivée",
  "On sale": "En vente",
  "Off until": "Désactivée jusqu’à",
  "on sale": "en vente",
  "Turn off": "Désactiver",
  "Guests and the till can't order anything in it until it's back on.":
    "Les clients et la caisse ne peuvent rien y commander tant qu’elle n’est pas réactivée.",
  "How long for": "Pour combien de temps",
  "Back on at": "Réactiver à",
  "Comes back on by itself:": "Se réactive toute seule :",
  "It comes back on by itself:": "Elle se réactive toute seule :",
  "is turned off": "est désactivée",
  "A manager can turn it back on from the Menu page.":
    "Un responsable peut la réactiver depuis la page Menu.",
  "On at every table": "Active à toutes les tables",
  "Off. Guests can still see the menu and pay.":
    "Désactivée. Les clients peuvent toujours voir le menu et payer.",
  "On at": "Active à",
  tables: "tables",
  "Guests here can order from their phone.":
    "Les clients peuvent commander depuis leur téléphone.",
  "The two printed codes have swapped tables.":
    "Les deux codes imprimés ont échangé leurs tables.",
  "Move the printed code from": "Déplacer le code imprimé de",
  "Use this when a printed code now sits on a different table. Nothing to reprint.":
    "À utiliser quand un code imprimé se trouve maintenant sur une autre table. Rien à réimprimer.",
  "Swap codes": "Échanger les codes",
  "NFC tag for": "Tag NFC pour",
  "Guests hold their phone to the tag and the same menu opens as with the QR code.":
    "Les clients approchent leur téléphone du tag et le même menu s’ouvre qu’avec le code QR.",
  "Write tag": "Écrire le tag",
  "Lock tag": "Verrouiller le tag",
  "Don't lock": "Ne pas verrouiller",
  "Lock it for good": "Verrouiller définitivement",
  "Tag link copied": "Lien du tag copié",
  "Copy tag link": "Copier le lien du tag",
  "Hold the tag against the back of this phone…":
    "Tenez le tag contre le dos de ce téléphone…",
  "Written. Test it with a guest's phone, then lock it.":
    "Écrit. Testez-le avec un autre téléphone, puis verrouillez-le.",
  "Lock this tag? This can't be undone.":
    "Verrouiller ce tag ? C’est irréversible.",
  "Hold the same tag against the phone again…":
    "Tenez de nouveau le même tag contre le téléphone…",
  "Locked. Nobody can change this tag now.":
    "Verrouillé. Personne ne peut plus modifier ce tag.",
  "Have a blank tag ready, then press Write tag.":
    "Préparez un tag vierge, puis appuyez sur Écrire le tag.",
  "This device can't write tags. Use Chrome on an Android phone, or copy this link into a tag-writing app.":
    "Cet appareil ne peut pas écrire de tags. Utilisez Chrome sur Android, ou copiez ce lien dans une application d’écriture de tags.",
  "A locked tag keeps this link for ever. If you make a new code for this table later, the tag stops working and has to be replaced. Any tag you hold to the phone next is locked, so use the right one.":
    "Un tag verrouillé garde ce lien pour toujours. Si vous créez plus tard un nouveau code pour cette table, le tag ne marchera plus et devra être remplacé. Le prochain tag approché du téléphone sera verrouillé : prenez le bon.",
  "Until it is locked, anyone with a phone could change where it leads.":
    "Tant qu’il n’est pas verrouillé, n’importe qui avec un téléphone peut changer son lien.",
  "This phone can't lock tags. Lock it with a tag-writing app, or anyone with a phone could change where it leads.":
    "Ce téléphone ne peut pas verrouiller les tags. Verrouillez-le avec une application, sinon n’importe qui peut changer son lien.",
  "Use NTAG213 or NTAG215 tags. On a metal table, use tags made for metal.":
    "Utilisez des tags NTAG213 ou NTAG215. Sur une table en métal, prenez des tags prévus pour le métal.",
  "Moving a stand to another table: swap the codes here. The tag moves with its stand, so don't rewrite it.":
    "Support déplacé vers une autre table : échangez les codes ici. Le tag suit son support, ne le réécrivez pas.",
  "Making a new code: the old tag stops working. Write it again, or replace it if it is locked.":
    "Nouveau code : l’ancien tag ne marche plus. Réécrivez-le, ou remplacez-le s’il est verrouillé.",
  "An NFC tag on a stand moves with its code, so leave it as it is.":
    "Le tag NFC d’un support suit son code : n’y touchez pas.",
  "The code is now on": "Le code est maintenant sur",
  "Choose a table": "Choisir une table",
  "Code printed for": "Code imprimé pour",
  "Both tables must be free of open tabs. If the printed codes show a table name, swap those labels too.":
    "Aucune des deux tables ne doit avoir d’addition ouverte. Si les codes imprimés affichent un nom de table, échangez aussi ces étiquettes.",
  "QR ordering is off": "Commande QR désactivée",
  "No one is at this table.": "Personne à cette table.",
  Remaining: "Restant",
  Served: "Servie",
  "Could not load orders": "Impossible de charger les commandes",
  "Nothing ordered yet.": "Rien de commandé pour le moment.",
  "Floor plan saved": "Plan de salle enregistré",
  "Drag tables into place. Pull the corner to resize.":
    "Faites glisser les tables. Tirez le coin pour redimensionner.",
  "Discard your changes?": "Abandonner vos modifications ?",
  "Keep editing": "Continuer",
  Discard: "Abandonner",
  "Save floor plan": "Enregistrer le plan",
  "Some tables overlap. Move them apart to save:":
    "Des tables se chevauchent. Écartez-les pour enregistrer :",
  "Arrow keys move it, Shift and arrow keys resize it, Delete takes it off the floor.":
    "Les flèches la déplacent, Maj et les flèches la redimensionnent, Suppr la retire du plan.",
  "Choose a table to rename, resize or move it to another area.":
    "Choisissez une table pour la renommer, la redimensionner ou la changer de zone.",
  "Tables to place": "Tables à placer",
  "Every table in this area is on the floor.":
    "Toutes les tables de cette zone sont sur le plan.",
  Shape: "Forme",
  Round: "Ronde",
  Square: "Carrée",
  Width: "Largeur",
  Height: "Hauteur",
  "Take off the floor": "Retirer du plan",
  smaller: "réduire",
  bigger: "agrandir",
  "Table (optional)": "Table (facultatif)",
  "No table": "Aucune table",
  "in use": "occupée",
  "Choose the table again": "Choisissez à nouveau la table",
  "Offline: the order keeps the table's name, but the table won't show as in use.":
    "Hors ligne : la commande garde le nom de la table, mais la table ne s’affichera pas comme occupée.",
  "Your Ovaal plan, how you pay for it, and past payments.":
    "Votre forfait Ovaal, votre mode de paiement et vos paiements passés.",
  "Build the bag, then take payment.": "Composez la commande, puis encaissez.",
  "Free trial": "Essai gratuit",
  "Payment needed": "Paiement requis",
  Monthly: "Mensuel",
  Quarterly: "Trimestriel",
  Yearly: "Annuel",
  Credit: "Crédit",
  "Paid to Ovaal": "Payé à Ovaal",
  Card: "Carte",
  "No plan yet": "Aucun forfait",
  "Choose a plan below to get started.":
    "Choisissez un forfait ci-dessous pour commencer.",
  "Your agreed price.": "Votre prix convenu.",
  "Your agreed price until {date}, then {standard}.":
    "Votre prix convenu jusqu’au {date}, puis {standard}.",
  "Your plan renews through Paystack.":
    "Votre forfait se renouvelle via Paystack.",
  "Your plan has ended. You can still take orders and cash. Choose a plan to turn the rest back on.":
    "Votre forfait est terminé. Vous pouvez toujours prendre des commandes et encaisser en espèces. Choisissez un forfait pour réactiver le reste.",
  "Your plan's features are off until this is paid. You can still take orders and cash.":
    "Les fonctions de votre forfait sont désactivées jusqu’au paiement. Vous pouvez toujours prendre des commandes et encaisser en espèces.",
  "Pay by {grace} to keep your plan's features on.":
    "Payez avant le {grace} pour garder les fonctions de votre forfait.",
  "Your plan starts when this is paid.":
    "Votre forfait commence dès le paiement.",
  "Your plan ends on {next} and won't renew.":
    "Votre forfait se termine le {next} et ne sera pas renouvelé.",
  "You move to {pending} on {next}. Until then nothing changes.":
    "Vous passez à {pending} le {next}. Rien ne change d’ici là.",
  "Your free trial ends on {next}.":
    "Votre essai gratuit se termine le {next}.",
  "Your free trial ends on {next}. We'll charge your card then.":
    "Votre essai gratuit se termine le {next}. Nous débiterons alors votre carte.",
  "Your free trial ends on {next}. Save a card to carry on without a break, or we'll send you a payment link.":
    "Votre essai gratuit se termine le {next}. Enregistrez une carte pour continuer sans interruption, ou nous vous enverrons un lien de paiement.",
  "Renews on {next}. Nothing to pay.":
    "Renouvellement le {next}. Rien à payer.",
  "Renews on {next}. We'll charge your card.":
    "Renouvellement le {next}. Nous débiterons votre carte.",
  "Renews on {next}. We'll send you a payment link.":
    "Renouvellement le {next}. Nous vous enverrons un lien de paiement.",
  "You have {amount} in credit for your next payment.":
    "Vous avez {amount} de crédit pour votre prochain paiement.",
  "Pay {amount}": "Payer {amount}",
  "Keep my plan": "Garder mon forfait",
  "Stay on my current plan": "Rester sur mon forfait actuel",
  "How you pay": "Mode de paiement",
  "A payment link by email and text": "Un lien de paiement par e-mail et SMS",
  "Change card": "Changer de carte",
  "Save a card": "Enregistrer une carte",
  "Paystack takes GHS 1 to check a new card. It comes off your next payment. Mobile money can't be charged automatically, so we send a link each time.":
    "Paystack prélève 1 GHS pour vérifier une nouvelle carte. Ce montant est déduit de votre prochain paiement. Le mobile money ne peut pas être débité automatiquement : nous envoyons un lien à chaque fois.",
  "Where we send bills": "Où envoyer les factures",
  "Phone for texts (optional)": "Téléphone pour les SMS (facultatif)",
  "Could not save this.": "Enregistrement impossible.",
  "Due {date}": "Dû le {date}",
  "Not paid": "Non payé",
  "Cancel plan": "Annuler le forfait",
  "Yes, cancel my plan": "Oui, annuler mon forfait",
  "Your plan stays on until {date}. After that you can still take orders and cash.":
    "Votre forfait reste actif jusqu’au {date}. Ensuite, vous pourrez toujours prendre des commandes et encaisser en espèces.",
  "Your plan ends straight away. You can still take orders and cash.":
    "Votre forfait se termine immédiatement. Vous pouvez toujours prendre des commandes et encaisser en espèces.",
  "Change plan": "Changer de forfait",
  "Your price was agreed with Ovaal. Contact us to change plan.":
    "Votre prix a été convenu avec Ovaal. Contactez-nous pour changer de forfait.",
  "How often you pay": "Fréquence de paiement",
  "Your plan": "Votre forfait",
  Choose: "Choisir",
  "Orders, kitchen, cash and shifts": "Commandes, cuisine, espèces et services",
  "Moving up starts today, less what's left of your current plan. Moving down starts at your next payment.":
    "Un forfait supérieur commence aujourd’hui, moins le reste de votre forfait actuel. Un forfait inférieur commence à votre prochain paiement.",
  "Checking your payment with Paystack…":
    "Vérification de votre paiement auprès de Paystack…",
  "Payment received. Your plan is active.":
    "Paiement reçu. Votre forfait est actif.",
  "Your card is saved. We'll charge it when your trial ends.":
    "Votre carte est enregistrée. Nous la débiterons à la fin de l’essai.",
  "Paystack hasn't confirmed this yet. It updates here as soon as they do.":
    "Paystack n’a pas encore confirmé. Cette page se mettra à jour dès que ce sera fait.",
  "Your credit covered this payment.": "Votre crédit a couvert ce paiement.",
  "Could not open Paystack.": "Impossible d’ouvrir Paystack.",
  "Done. Your plan stays as it is.":
    "C’est fait. Votre forfait reste inchangé.",
  "Could not undo this change.": "Impossible d’annuler ce changement.",
  "Your plan is updated.": "Votre forfait est mis à jour.",
  "Could not change your plan.": "Impossible de changer votre forfait.",
  "Your plan is cancelled.": "Votre forfait est annulé.",
  "Could not cancel your plan.": "Impossible d’annuler votre forfait.",
  "No plans are on sale yet.": "Aucun forfait n’est encore proposé.",
  "Contact Ovaal to set up your plan.":
    "Contactez Ovaal pour configurer votre forfait.",
  "Only people who manage settings can see billing.":
    "Seules les personnes qui gèrent les paramètres voient la facturation.",
  "Ask the owner if you need to change the plan.":
    "Demandez au propriétaire pour changer de forfait.",
  "Your plan's features are off until you pay {amount}. You can still take orders and cash.":
    "Les fonctions de votre forfait sont désactivées jusqu’au paiement de {amount}. Vous pouvez toujours prendre des commandes et encaisser en espèces.",
  "Your Ovaal payment of {amount} is overdue. Pay by {date} to keep your plan's features on.":
    "Votre paiement Ovaal de {amount} est en retard. Payez avant le {date} pour garder les fonctions de votre forfait.",
  "Pay now": "Payer",
  "Finish paying {amount} to start your plan.":
    "Terminez le paiement de {amount} pour commencer votre forfait.",
  "Finish payment": "Terminer le paiement",
  "Your Ovaal plan has ended. You can still take orders and cash.":
    "Votre forfait Ovaal est terminé. Vous pouvez toujours prendre des commandes et encaisser en espèces.",
  "Your free trial ends on {date}. Save a card now to carry on without a break.":
    "Votre essai gratuit se termine le {date}. Enregistrez une carte pour continuer sans interruption.",
  "It is off until your Ovaal plan is paid.":
    "Désactivé jusqu’au paiement de votre forfait Ovaal.",
  "This isn't in your plan.": "Ce n’est pas inclus dans votre forfait.",
  "Ask the owner to turn it on.": "Demandez au propriétaire de l’activer.",
  "See what's due": "Voir ce qui est dû",
  Upgrade: "Changer de forfait",
  "Mobile money at the till": "Mobile money à la caisse",
  "Selling offline": "Vente hors ligne",
  "QR ordering at tables": "Commande QR à table",
  "QR ordering for walk-ins": "Commande QR au comptoir",
  "Order-ready texts": "SMS de commande prête",
  "Performance reports": "Rapports de performance",
  "Daily sales email": "E-mail de ventes quotidien",
  "Accountant export": "Export comptable",
  "Custom staff permissions": "Permissions personnalisées",
  "Phone ordering": "Commande par téléphone",
  "Allergens not checked": "Allergènes non vérifiés",
  "Checked: no listed allergens": "Vérifié : aucun allergène de la liste",
  Contains: "Contient",
  Allergens: "Allergènes",
  "Not checked": "Non vérifié",
  Checked: "Vérifié",
  "Guests are told to ask staff.":
    "Les clients sont invités à demander au personnel.",
  "You know everything that is in it.":
    "Vous connaissez tout ce qu’il contient.",
  "It contains": "Il contient",
  "Tick everything in the item and in any of its choices and extras.":
    "Cochez tout ce que contiennent le plat, ses choix et ses suppléments.",
  "Nothing ticked tells guests it has none of these.":
    "Si rien n’est coché, les clients verront qu’il n’en contient aucun.",
  "It suits these diets": "Il convient à ces régimes",
  "Save allergens and diets": "Enregistrer allergènes et régimes",
  "Allergens and diets": "Allergènes et régimes",
  "Guests with an allergy rely on this.": "Les clients allergiques s’y fient.",
  "Could not load the allergen list.":
    "Impossible de charger la liste des allergènes.",
  "Saved at every branch.": "Enregistré dans toutes les succursales.",
  Arrange: "Ordonner",
  "Order of": "Ordre de",
  Pinned: "Épinglés",
  "Not pinned": "Non épinglés",
  Pin: "Épingler",
  Unpin: "Désépingler",
  "Move up": "Monter",
  "Move down": "Descendre",
  "Could not save the order.": "Impossible d’enregistrer l’ordre.",
  "Pinned items come first on the guest menu. The rest follow, most ordered first.":
    "Les articles épinglés viennent en premier sur le menu client. Les autres suivent, les plus commandés d’abord.",
  "Nothing pinned. The most ordered items come first.":
    "Rien d’épinglé. Les articles les plus commandés viennent en premier.",
  Peanut: "Arachide",
  "Tree nuts": "Fruits à coque",
  Dairy: "Lait",
  Egg: "Œuf",
  Fish: "Poisson",
  Shellfish: "Crustacés",
  Mollusc: "Mollusques",
  Soy: "Soja",
  "Wheat gluten": "Gluten de blé",
  Sesame: "Sésame",
  Mustard: "Moutarde",
  Celery: "Céleri",
  Sulphites: "Sulfites",
  Lupin: "Lupin",
  Vegetarian: "Végétarien",
  Vegan: "Végan",
  Pescatarian: "Pescétarien",
  Halal: "Halal",
  "No pork": "Sans porc",
  "No beef": "Sans bœuf",
  "Low spice": "Peu épicé",
  "Wait times guests see": "Temps d’attente affichés aux clients",
  "Waits and phone orders": "Attente et commandes par téléphone",
  "Taking phone orders": "Accepte les commandes par téléphone",
  "Paused by staff. Guests can’t order from here.":
    "En pause par l’équipe. Les clients ne peuvent pas commander ici.",
  "Paused: at its limit of open phone orders.":
    "En pause : limite de commandes par téléphone atteinte.",
  "Pause phone orders": "Mettre les commandes en pause",
  "Resume phone orders": "Reprendre les commandes",
  "open now": "en cours",
  "Limit of open phone orders": "Limite de commandes par téléphone en cours",
  "No limit": "Sans limite",
  "At the limit": "Une fois la limite atteinte",
  "Pause new orders": "Mettre les nouvelles commandes en pause",
  "Show a longer wait": "Afficher une attente plus longue",
  "Resumed. The limit is ignored for 30 minutes.":
    "Reprise. La limite est ignorée pendant 30 minutes.",
  "All orders": "Toutes les commandes",
  Automatic: "Automatique",
  Quiet: "Calme",
  Busy: "Chargé",
  "Very busy": "Très chargé",
  About: "Environ",
  until: "jusqu’à",
  "No wait shown. Add preparation times to your menu.":
    "Aucune attente affichée. Ajoutez des temps de préparation à votre menu.",
  "Promotions and discount codes at the till.":
    "Promotions et codes de réduction à la caisse.",
  "Stock levels, recipes and shift stock counts.":
    "Niveaux de stock, recettes et inventaires de service.",
  "See and arrange your tables on a map of the room.":
    "Voyez et disposez vos tables sur un plan de la salle.",
  "Guests scan a code on their table to order and pay.":
    "Les clients scannent un code sur leur table pour commander et payer.",
  "Keep customer details and see what they order.":
    "Conservez les coordonnées des clients et voyez leurs commandes.",
  "Sales, best sellers, busy times and staff results.":
    "Ventes, meilleures ventes, heures de pointe et résultats du personnel.",
  "An assistant answers calls and takes orders.":
    "Un assistant répond aux appels et prend les commandes.",
  "Every payment, what Paystack paid out, and whether the two agree.":
    "Chaque paiement, ce que Paystack a versé, et si les deux concordent.",
  "Payments views": "Vues des paiements",
  "Daily check": "Contrôle quotidien",
  "Search reference, ticket, or amount":
    "Rechercher une référence, un ticket ou un montant",
  "Filter by method": "Filtrer par moyen de paiement",
  "All methods": "Tous les moyens",
  "Could not load payments.": "Impossible de charger les paiements.",
  "No payments match these filters.":
    "Aucun paiement ne correspond à ces filtres.",
  "No payments yet. They appear here as orders are paid.":
    "Aucun paiement pour l’instant. Ils apparaissent ici dès que les commandes sont payées.",
  "No order": "Aucune commande",
  "Ends in": "Se termine par",
  "Needs a refund": "À rembourser",
  "Payment receipt": "Reçu de paiement",
  "Part of a payment of": "Partie d’un paiement de",
  "Other deductions": "Autres déductions",
  "Receipt copied": "Reçu copié",
  "Couldn’t copy the receipt": "Impossible de copier le reçu",
  "Share receipt": "Partager le reçu",
  "Copy receipt": "Copier le reçu",
  "Close receipt": "Fermer le reçu",
  "The network can look this payment up by its transaction ID.":
    "L’opérateur peut retrouver ce paiement grâce à son identifiant de transaction.",
  "Paystack can look this payment up by its reference.":
    "Paystack peut retrouver ce paiement grâce à sa référence.",
  "This money came in after the order was cancelled or already paid. Refund it from Paystack.":
    "Cet argent est arrivé après l’annulation ou le paiement de la commande. Remboursez-le depuis Paystack.",
  payouts: "les versements",
  "Could not load payouts.": "Impossible de charger les versements.",
  "Connect Paystack to see payouts":
    "Connectez Paystack pour voir les versements",
  "Payouts are read from your restaurant’s own Paystack account.":
    "Les versements sont lus depuis le compte Paystack de votre restaurant.",
  "Open payout settings": "Ouvrir les paramètres de versement",
  "Reading payouts from Paystack…": "Lecture des versements depuis Paystack…",
  "Last read from Paystack": "Dernière lecture depuis Paystack :",
  "Payouts have not been read yet.": "Les versements n’ont pas encore été lus.",
  "Read again": "Relire",
  "Couldn’t read payouts from Paystack.":
    "Impossible de lire les versements depuis Paystack.",
  "Paystack is connected with a test key, so no real money is taken or paid out.":
    "Paystack est connecté avec une clé de test : aucun argent réel n’est encaissé ni versé.",
  "Paid out": "Versé",
  "On its way": "En cours",
  Expected: "Prévu",
  "Couldn’t save where payouts go":
    "Impossible d’enregistrer la destination des versements",
  "Bank or wallet payouts go to":
    "Banque ou portefeuille recevant les versements",
  "Copy it from your Paystack settings. Use only the last 4 digits, for example GCB Bank ending 1234.":
    "Copiez-la depuis vos paramètres Paystack. N’indiquez que les 4 derniers chiffres, par exemple GCB Bank se terminant par 1234.",
  "Not added yet": "Pas encore indiqué",
  "Paystack doesn’t share this with Ovaal, so this is what you wrote. Changing it here doesn’t change it on Paystack.":
    "Paystack ne transmet pas cette information à Ovaal : c’est ce que vous avez saisi. La modifier ici ne la modifie pas chez Paystack.",
  "Still to come": "À venir",
  "Paystack pays out on the next working day. Its fees come off these amounts, and public holidays can add a day.":
    "Paystack verse le jour ouvré suivant. Ses frais sont déduits de ces montants, et les jours fériés peuvent ajouter un jour.",
  "No payouts in the last 60 days.": "Aucun versement ces 60 derniers jours.",
  "Customers paid": "Payé par les clients",
  Fees: "Frais",
  "Paid into": "Versé sur",
  Payout: "Versement",
  "Paid, but not in any payout yet": "Payé, mais dans aucun versement",
  "The payout holding this payment failed":
    "Le versement contenant ce paiement a échoué",
  "The payout has a different amount":
    "Le versement indique un montant différent",
  "In a payout, but not on any order":
    "Dans un versement, mais sur aucune commande",
  "Paid on orders": "Payé sur les commandes",
  Settled: "Réglé",
  "to check": "à vérifier",
  "Awaiting payout": "En attente de versement",
  Matches: "Concorde",
  "MoMo and QR payments from the last 30 days, by the day customers paid, against what Paystack paid out for them. Cash, transfers and MoMo to your own number never go through Paystack.":
    "Paiements MoMo et QR des 30 derniers jours, par jour de paiement, comparés à ce que Paystack a versé. Les espèces, les virements et le MoMo envoyé à votre numéro ne passent jamais par Paystack.",
  "No MoMo or QR payments in the last 30 days.":
    "Aucun paiement MoMo ou QR ces 30 derniers jours.",
  Payments: "Paiements",
  Time: "Heure",
  Method: "Moyen",
  Date: "Date",
  Receipt: "Reçu",
  Edit: "Modifier",
  Add: "Ajouter",
  "AT payments are temporarily unavailable, please use MTN, Telecel or cash":
    "Les paiements AT sont temporairement indisponibles, utilisez MTN, Telecel ou les espèces",
  "AT codes don’t always arrive. If this one doesn’t, choose Later, then use MTN, Telecel or cash.":
    "Les codes AT n’arrivent pas toujours. Si celui-ci n’arrive pas, choisissez Later, puis utilisez MTN, Telecel ou les espèces.",
  Stations: "Postes",
  Station: "Poste",
  stations: "les postes",
  "All stations": "Tous les postes",
  "orders together": "commandes ensemble",
  Gathering: "Regroupement",
  "Start all": "Tout commencer",
  "Mark all ready": "Tout marquer prêt",
  "Print these orders together": "Imprimer ces commandes ensemble",
  "The station this screen was showing has been removed.":
    "Le poste affiché sur cet écran a été supprimé.",
  "It now shows": "Il affiche maintenant",
  "It now shows every order.": "Il affiche maintenant toutes les commandes.",
  Dismiss: "Fermer",
  "Updating…": "Mise à jour…",
  Off: "Désactivé",
  "30 seconds": "30 secondes",
  "1 minute": "1 minute",
  "2 minutes": "2 minutes",
  "5 minutes": "5 minutes",
  "Station saved": "Poste enregistré",
  "Station removed": "Poste supprimé",
  "Station name": "Nom du poste",
  "What guests see (optional)": "Ce que voient les clients (facultatif)",
  "Makes everything else": "Prépare tout le reste",
  "Items with no station come here. One station always does this, so nothing is missed.":
    "Les articles sans poste arrivent ici. Un poste le fait toujours, pour que rien ne soit oublié.",
  "Categories made here": "Catégories préparées ici",
  "Send particular items here, whatever their category":
    "Envoyer ici certains articles, quelle que soit leur catégorie",
  "Items made here": "Articles préparés ici",
  "Search menu items": "Rechercher des articles du menu",
  "Make several orders together": "Préparer plusieurs commandes ensemble",
  "Orders that arrive within this time are gathered into one ticket, such as 6× Club for three tables.":
    "Les commandes reçues pendant ce délai sont regroupées sur un seul ticket, par exemple 6× Club pour trois tables.",
  "Remove station": "Supprimer le poste",
  "Add station": "Ajouter un poste",
  "Send drinks to the bar and food to the kitchen. Each station gets a screen with only its own items.":
    "Envoyez les boissons au bar et les plats en cuisine. Chaque poste a un écran avec ses seuls articles.",
  "Could not load stations.": "Impossible de charger les postes.",
  "Everything goes to one kitchen screen.":
    "Tout arrive sur un seul écran de cuisine.",
  "Add your kitchen first, then the bar. The first station makes everything until you say otherwise.":
    "Ajoutez d’abord la cuisine, puis le bar. Le premier poste prépare tout jusqu’à nouvel ordre.",
  "Everything else": "Tout le reste",
  "No categories chosen": "Aucune catégorie choisie",
  "Switch branch": "Changer de succursale",
  "Open branch": "Ouvrir la succursale",
  "Current branch": "Succursale actuelle",
  Branches: "Succursales",
  Branch: "Succursale",
  "Branches and staff": "Succursales et personnel",
  "Add branch": "Ajouter une succursale",
  "Add a branch for {name}": "Ajouter une succursale pour {name}",
  "You're here": "Vous êtes ici",
  "Enter the PIN you use at this branch.":
    "Saisissez le code PIN que vous utilisez dans cette succursale.",
  "They sign in there with the PIN they already use.":
    "Cette personne s'y connecte avec son code PIN habituel.",
  "Your branches, and who works at each one.":
    "Vos succursales et les personnes qui y travaillent.",
  "{count} offline orders on this till haven't been sent. They're sent when you come back to this branch.":
    "{count} commandes hors ligne de cette caisse n'ont pas été envoyées. Elles le seront à votre retour dans cette succursale.",
  "{count} branches at {price} each": "{count} succursales à {price} chacune",
  "{brand} pays for this branch.": "{brand} paie pour cette succursale.",
  "The plan and bills are managed at {branch}.":
    "L'abonnement et les factures sont gérés à {branch}.",
  "Could not switch branch.": "Impossible de changer de succursale.",
  "Could not load your branches.": "Impossible de charger vos succursales.",
  "Could not add the branch.": "Impossible d'ajouter la succursale.",
  "Shared menu": "Carte commune",
  "Item sales by branch": "Ventes d'articles par succursale",
  "One menu for every branch. Each branch can set its own price, or not sell an item.":
    "Une seule carte pour toutes les succursales. Chacune peut fixer son propre prix ou ne pas vendre un article.",
  "Could not load the shared menu.": "Impossible de charger la carte commune.",
  "Share items from this branch": "Partager des articles de cette succursale",
  "Every branch gets them, with their choices and at the same price.":
    "Toutes les succursales les reçoivent, avec leurs choix et au même prix.",
  Share: "Partager",
  "Could not share these items.": "Impossible de partager ces articles.",
  "Could not load this branch's menu.":
    "Impossible de charger la carte de cette succursale.",
  "Everything this branch sells is already shared.":
    "Tout ce que vend cette succursale est déjà partagé.",
  "Choose all": "Tout sélectionner",
  "Clear all": "Tout désélectionner",
  "Add item": "Ajouter un article",
  "Add a shared item": "Ajouter un article commun",
  "Nothing is shared yet": "Rien n'est encore partagé",
  "Start with items this branch already sells. Each branch's own menu stays as it is.":
    "Commencez par des articles que cette succursale vend déjà. La carte propre à chaque succursale ne change pas.",
  "Off the menu": "Hors carte",
  "own item": "article propre",
  "not sold": "non vendu",
  "Add choices": "Ajouter des choix",
  "Edit {name}": "Modifier {name}",
  "Changes reach every branch. A branch's own price stays as it is.":
    "Les modifications s'appliquent à toutes les succursales. Le prix propre à une succursale ne change pas.",
  "Take off every menu": "Retirer de toutes les cartes",
  "Put back on the menu": "Remettre à la carte",
  "Shared price (GHS)": "Prix commun (GHS)",
  "Preparation time (minutes)": "Temps de préparation (minutes)",
  "Change photo": "Changer la photo",
  "Add a photo": "Ajouter une photo",
  "At each branch": "Dans chaque succursale",
  "Leave a price empty to follow the shared price, {price}.":
    "Laissez un prix vide pour suivre le prix commun, {price}.",
  "Price at {branch} (GHS)": "Prix à {branch} (GHS)",
  "Sell at {branch}": "Vendre à {branch}",
  "Sold here": "Vendu ici",
  "Not sold here": "Non vendu ici",
  "Sold out there now": "Épuisé là-bas en ce moment",
  "Use the shared item": "Utiliser l'article commun",
  "This branch has its own item with this name. It can follow the shared one and keep its price.":
    "Cette succursale a son propre article de ce nom. Il peut suivre l'article commun et garder son prix.",
  "Could not save this branch.": "Impossible d'enregistrer cette succursale.",
  "Could not save this item.": "Impossible d'enregistrer cet article.",
  "Could not upload the photo.": "Impossible d'envoyer la photo.",
  "Enter an item name.": "Saisissez le nom de l'article.",
  "Use a valid cedi amount with no more than two decimal places.":
    "Saisissez un montant en cedis valide, avec deux décimales au plus.",
  "Enter the preparation time in whole minutes.":
    "Saisissez le temps de préparation en minutes entières.",
  "Add shared choices": "Ajouter des choix communs",
  "Changes reach every item and branch that uses them.":
    "Les modifications s'appliquent à tous les articles et succursales qui les utilisent.",
  "Pick at most": "Choisir au plus",
  "Options and extra price (GHS)": "Options et supplément (GHS)",
  "Option name": "Nom de l'option",
  "Extra price (GHS)": "Supplément (GHS)",
  "Add option": "Ajouter une option",
  "Enter a name for the choices.": "Saisissez un nom pour ces choix.",
  "Enter a name for every option.": "Saisissez un nom pour chaque option.",
  "Check how many options guests can pick.":
    "Vérifiez le nombre d'options que les clients peuvent choisir.",
  "Use an extra price like 5.00, or 0.00 when it is included.":
    "Saisissez un supplément comme 5.00, ou 0.00 s'il est inclus.",
  "Could not save these choices.": "Impossible d'enregistrer ces choix.",
  "What each branch sold, side by side. Before discounts, taxes and refunds.":
    "Ce que chaque succursale a vendu, côte à côte. Avant remises, taxes et remboursements.",
  Show: "Afficher",
  "Number sold": "Quantité vendue",
  "Sales value": "Montant des ventes",
  "Someone else changed this while you had it open. What you typed is still here.":
    "Quelqu'un d'autre a modifié ceci pendant que vous l'aviez ouvert. Ce que vous avez saisi est toujours là.",
  "Now saved": "Enregistré actuellement",
  "Keep what I typed": "Garder ma saisie",
  "Use the latest": "Utiliser la dernière version",
  "Could not load item sales.": "Impossible de charger les ventes d'articles.",
  "No sales in these dates": "Aucune vente à ces dates",
  "Try a longer range.": "Essayez une période plus longue.",
  Item: "Article",
  "This item comes from your brand's shared menu. You can change its price here, or stop selling it.":
    "Cet article vient de la carte commune de votre marque. Vous pouvez modifier son prix ici ou cesser de le vendre.",
  "Price at this branch (GHS)": "Prix dans cette succursale (GHS)",
  "Sell this item at this branch": "Vendre cet article dans cette succursale",
  "Shared menu · not sold here": "Carte commune · non vendu ici",
  "Shared menu · own price": "Carte commune · prix propre",
  "This comes from your brand’s shared menu. Only its price and availability can change here.":
    "Ceci vient de la carte commune de votre marque. Seuls le prix et la disponibilité peuvent être modifiés ici.",
  "Add with a kitchen note": "Ajouter avec une note pour la cuisine",
  "Large text": "Grand texte",
  "To make": "À préparer",
  "Nothing to make.": "Rien à préparer.",
  "New orders appear here, oldest first.":
    "Les nouvelles commandes s’affichent ici, la plus ancienne en premier.",
  "Ready to collect": "Prêtes à retirer",
  Collected: "Remise",
  Start: "Commencer",
  "Mark ready": "Marquer prête",
  "Order note": "Note de la commande",
  "Nothing is ready yet.": "Rien n’est prêt pour l’instant.",
  "Connecting…": "Connexion…",
  "This screen is switched off": "Cet écran est désactivé",
  "Ask a manager for a new link in Settings.":
    "Demandez un nouveau lien à un responsable, dans les paramètres.",
  "Ready screen": "Écran « Prêt »",
  "A counter screen with the first names of customers whose orders are ready. Names leave when collected, or after 15 minutes. Open the link on that screen; nobody needs to sign in.":
    "Un écran au comptoir avec les prénoms des clients dont la commande est prête. Un prénom disparaît au retrait, ou après 15 minutes. Ouvrez le lien sur cet écran, sans connexion.",
  "Open screen": "Ouvrir l’écran",
  "Copy link": "Copier le lien",
  "Link copied": "Lien copié",
  "Could not copy the link": "Impossible de copier le lien",
  "Could not change the Ready screen.":
    "Impossible de modifier l’écran « Prêt ».",
  "Switching it off closes every open screen. Switching it on again makes a new link.":
    "La désactivation ferme tous les écrans ouverts. La réactivation crée un nouveau lien.",
  "Add to order": "Ajouter à la commande",
  Integrations: "Intégrations",
  "Take orders from delivery apps in Ovaal.":
    "Recevez les commandes des applis de livraison dans Ovaal.",
  "Could not load delivery apps.":
    "Impossible de charger les applis de livraison.",
  "delivery apps": "applis de livraison",
  "No delivery app is available yet":
    "Aucune appli de livraison n’est encore disponible",
  "Ovaal can’t connect to a delivery app yet. You will link your store here once it can.":
    "Ovaal ne peut pas encore se connecter à une appli de livraison. Vous pourrez associer votre établissement ici dès que ce sera possible.",
  "The store was not linked. Start again to allow it.":
    "L’établissement n’a pas été associé. Recommencez pour l’autoriser.",
  "Store linked": "Établissement associé",
  "Store unlinked": "Établissement dissocié",
  Linked: "Associé",
  "Not linked": "Non associé",
  "Link store": "Associer",
  Unlink: "Dissocier",
  "Unlink store": "Dissocier l’établissement",
  "Keep it linked": "Garder associé",
  "New orders from this app will stop arriving in Ovaal.":
    "Les nouvelles commandes de cette appli n’arriveront plus dans Ovaal.",
  "Code from the delivery app": "Code de l’appli de livraison",
  "Accept orders automatically": "Accepter les commandes automatiquement",
  "Orders go straight to the kitchen while a shift is open. One that can’t be accepted, such as a sold-out item, waits for you.":
    "Les commandes vont directement en cuisine tant qu’un service est ouvert. Celle qui ne peut pas être acceptée, par exemple si un article est épuisé, vous attend.",
  "Time to accept": "Délai pour accepter",
  "An alarm sounds while an order waits. If nobody accepts it in time, it is rejected on the delivery app.":
    "Une alarme sonne tant qu’une commande attend. Si personne ne l’accepte à temps, elle est refusée sur l’appli de livraison.",
  minutes: "minutes",
  "Not updated on the app": "Pas à jour sur l’appli",
  "Not on your menu": "Absent de votre menu",
  "Delivery orders": "Commandes en livraison",
  "Delivery orders to accept": "Commandes en livraison à accepter",
  "Delivery app not updated": "Appli de livraison pas à jour",
  "Silence the alarm": "Couper l’alarme",
  "Hide delivery orders": "Masquer les commandes en livraison",
  "Show delivery orders": "Afficher les commandes en livraison",
  "Time left": "Temps restant",
  "Paid on the delivery app": "Payé sur l’appli de livraison",
  "Why reject it?": "Pourquoi la refuser ?",
  "Too busy": "Trop de commandes",
  "Sold out": "Épuisé",
  "Closing soon": "Bientôt fermé",
  Reject: "Refuser",
  Accept: "Accepter",
  "The delivery app doesn’t have this order’s latest status. Carry on, and update it in their app if this stays here.":
    "L’appli de livraison n’a pas le dernier statut de cette commande. Continuez, et mettez-la à jour dans leur appli si ce message reste affiché.",
  "Cancel or refund this order in the delivery app.":
    "Annulez ou remboursez cette commande dans l’appli de livraison.",
  "Delivery app": "Appli de livraison",
  "Charged to room": "Mis sur la chambre",
  "Charged to rooms": "Mis sur les chambres",
  "Charged to the guest’s room": "Mis sur la chambre du client",
  "Not received yet. The hotel bills these to the guests.":
    "Pas encore reçu. L’hôtel les facture aux clients.",
  "Room service": "Service en chambre",
  "Room charges": "Notes de chambre",
  "Room charges to check": "Notes de chambre à vérifier",
  "Check the name and room with the hotel. The kitchen starts once you accept.":
    "Vérifiez le nom et la chambre auprès de l’hôtel. La cuisine commence une fois que vous acceptez.",
  "Could not answer this room charge.":
    "Impossible de répondre à cette note de chambre.",
  Guest: "Client",
  Room: "Chambre",
  "Scanned at": "Scanné à",
  Refuse: "Refuser",
  "Why refuse it? The guest sees this and can pay another way.":
    "Pourquoi la refuser ? Le client voit la raison et peut payer autrement.",
  "Name and room don’t match": "Le nom et la chambre ne correspondent pas",
  "This room can’t take charges": "Cette chambre n’accepte pas de notes",
  "Please call reception": "Appelez la réception",
  "What the hotel bills to rooms for one business day. This money is not in your takings.":
    "Ce que l’hôtel facture aux chambres pour une journée d’activité. Cet argent n’est pas dans vos encaissements.",
  "Business day": "Journée d’activité",
  "Download statement": "Télécharger le relevé",
  "Could not load the room charges.":
    "Impossible de charger les notes de chambre.",
  "Nothing was charged to rooms on this day.":
    "Rien n’a été mis sur les chambres ce jour-là.",
  "Total to bill to rooms": "Total à facturer aux chambres",
  "Still charged to the room": "Encore sur la chambre",
  "Tell the hotel to bill the guest less. No money is returned.":
    "Demandez à l’hôtel de facturer moins au client. Aucun argent n’est rendu.",
  "Amount to take off the room (GHS)": "Montant à retirer de la chambre (GHS)",
  "I have told the hotel to take this off the room.":
    "J’ai demandé à l’hôtel de retirer ce montant de la chambre.",
  "Hotel room ordering": "Commande en chambre d’hôtel",
  "Guests scan a code in their room, order, and pay by card or mobile money. Needs Paystack.":
    "Les clients scannent un code dans leur chambre, commandent et paient par carte ou mobile money. Paystack est requis.",
  "Charge to room": "Mettre sur la chambre",
  "Lets room guests ask to put an order on their room. Staff check the name and room and accept each one in Tables before the kitchen starts. The hotel bills the guest.":
    "Permet aux clients de demander à mettre une commande sur leur chambre. Le personnel vérifie le nom et la chambre et accepte chaque demande dans Tables avant que la cuisine commence. L’hôtel facture le client.",
  "Room 204": "Chambre 204",
  Table: "Table",
  "Table 4": "Table 4",
  "Walk-in": "Sans table",
  "Show me around": "Me faire visiter",
  Skip: "Passer",
  "You’ll find it under More.": "Vous le trouverez sous Plus.",
  "Welcome to Ovaal": "Bienvenue sur Ovaal",
  "Here is a quick look at what you’ll use. Skip it whenever you like, and find it again in your profile menu.":
    "Voici un aperçu rapide de ce que vous utiliserez. Passez-le quand vous voulez et retrouvez-le dans le menu de votre profil.",
  "Open the shift": "Ouvrir le service",
  "Orders need an open shift. Enter the cash in the drawer to open it, and count the cash again when you close.":
    "Il faut un service ouvert pour prendre des commandes. Saisissez le montant en caisse pour l’ouvrir, puis recomptez la caisse à la fermeture.",
  "Take an order": "Prendre une commande",
  "Tap what the customer wants to add it to the bag. Open the bag to check the order.":
    "Touchez ce que le client souhaite pour l’ajouter au panier. Ouvrez le panier pour vérifier la commande.",
  "Take the payment": "Encaisser le paiement",
  "In the bag, choose how the customer is paying, then place the order.":
    "Dans le panier, choisissez le moyen de paiement du client, puis passez la commande.",
  "Follow the kitchen tickets": "Suivre les tickets en cuisine",
  "New orders appear by themselves. Use the button on a ticket to start cooking, mark it ready, then complete it.":
    "Les nouvelles commandes s’affichent toutes seules. Utilisez le bouton du ticket pour lancer la préparation, la marquer prête, puis la terminer.",
  "New orders appear by themselves, and you can see how far along each one is.":
    "Les nouvelles commandes s’affichent toutes seules et vous voyez où en est chacune.",
  "Set up the menu": "Préparer la carte",
  "Add dishes and prices, and switch off anything that has run out.":
    "Ajoutez les plats et les prix, et désactivez ce qui est épuisé.",
  "Add your team": "Ajouter votre équipe",
  "Give each person an account and their roles. They choose their own PIN the first time they sign in.":
    "Donnez à chacun un compte et ses rôles. Chacun choisit son code PIN à sa première connexion.",
  "Let guests order by QR": "Commandes des clients par QR",
  "In Settings, open QR ordering to create your codes and print them.":
    "Dans les Paramètres, ouvrez Commande QR pour créer vos codes et les imprimer.",
  "See how you’re doing": "Suivre vos résultats",
  "Performance shows your sales, best sellers and shifts for the dates you pick.":
    "Performance affiche vos ventes, vos meilleures ventes et vos services pour les dates choisies.",
  Offers: "Offres",
  "Offers by text": "Offres par SMS",
  "Text offers": "Envoyer des offres par SMS",
  "Food hall": "Espace de restauration",
  "Several vendors behind one QR code. Guests order from any of them and pay once.":
    "Plusieurs stands derrière un seul code QR. Les clients commandent auprès de chacun et paient une seule fois.",
  "Could not load your food hall":
    "Impossible de charger votre espace de restauration",
  "Run a food hall": "Gérer un espace de restauration",
  "Your walk-in QR codes open your vendors' menus instead of your own. Needs your own Paystack account.":
    "Vos codes QR à emporter ouvrent les menus de vos stands au lieu du vôtre. Nécessite votre propre compte Paystack.",
  "Connect Paystack in Payouts first.":
    "Connectez d’abord Paystack dans Versements.",
  Vendors: "Stands",
  Vendor: "Stand",
  "Paystack pays each vendor its own sales, less its share of Paystack's fee. You take no cut.":
    "Paystack verse à chaque stand ses propres ventes, moins sa part des frais Paystack. Vous ne prélevez rien.",
  "Waiting for them to agree": "En attente de leur accord",
  Selling: "En vente",
  "Needs a payout account": "Compte de versement requis",
  "Vendor's sign-in code": "Code de connexion du stand",
  Invite: "Inviter",
  Confirm: "Confirmer",
  "They find it in Settings, under Restaurant. Their owner has to agree and say where to be paid.":
    "Il se trouve dans Paramètres, sous Restaurant. Leur propriétaire doit accepter et indiquer où être payé.",
  "You sell in this food hall.": "Vous vendez dans cet espace de restauration.",
  "This food hall invited you to sell there. You keep your own menu, kitchen screen and reports.":
    "Cet espace de restauration vous invite à y vendre. Vous gardez votre menu, votre écran de cuisine et vos rapports.",
  "Paid to": "Versé à",
  "Agree and join": "Accepter et rejoindre",
  "Change payout account": "Changer le compte de versement",
  "Choose where to be paid": "Choisir où être payé",
  "Leave food hall": "Quitter l’espace de restauration",
  Decline: "Refuser",
  "Payout account": "Compte de versement",
  "Name on the account": "Nom du titulaire du compte",
  "Bank or mobile money network": "Banque ou réseau mobile money",
  "No bank matches.": "Aucune banque ne correspond.",
  "Account or wallet number": "Numéro de compte ou de portefeuille",
  "Enter the name on the account.": "Saisissez le nom du titulaire du compte.",
  "Choose a bank or mobile money network.":
    "Choisissez une banque ou un réseau mobile money.",
  "Enter the account or wallet number, digits only.":
    "Saisissez le numéro de compte ou de portefeuille, chiffres uniquement.",
  "Could not load the banks. Close this and try again.":
    "Impossible de charger les banques. Fermez et réessayez.",
  "Food hall sales": "Ventes de l’espace de restauration",
  "Orders guests paid for through your QR codes. What vendors sell at their own till isn't here.":
    "Commandes payées par les clients via vos codes QR. Les ventes des stands à leur propre caisse n’y figurent pas.",
  Sales: "Ventes",
  "Paystack fees": "Frais Paystack",
  "To refund": "À rembourser",
  "Whole food hall": "Tout l’espace",
  "Could not load the sales.": "Impossible de charger les ventes.",
  "Some paid orders couldn't be placed. Those guests are listed under Refunds to make.":
    "Certaines commandes payées n’ont pas pu être passées. Ces clients figurent sous Remboursements à faire.",
  "Refunds to make": "Remboursements à faire",
  "Make each refund in Paystack first, then mark it here. Marking it doesn't send any money.":
    "Effectuez d’abord chaque remboursement dans Paystack, puis marquez-le ici. Cela n’envoie pas d’argent.",
  "Mark as refunded": "Marquer comme remboursé",
  "Yes, I refunded it in Paystack": "Oui, je l’ai remboursé dans Paystack",
  "Text offers to guests who agreed to get them, and see who came back.":
    "Envoyez des offres par SMS aux clients qui les ont acceptées et voyez qui est revenu.",
  "The price of a text isn't set yet. You can prepare offers now and send them once it is.":
    "Le prix d’un SMS n’est pas encore fixé. Vous pouvez préparer des offres dès maintenant et les envoyer ensuite.",
  "Texts can't be sent yet, because texting or the guest website isn't set up. You can prepare offers now.":
    "Les SMS ne peuvent pas encore être envoyés, car l’envoi ou le site des clients n’est pas configuré. Vous pouvez déjà préparer des offres.",
  "Each text costs": "Prix d’un SMS :",
  "This month:": "Ce mois-ci :",
  texts: "SMS",
  Sent: "Envoyé",
  Sending: "Envoi en cours",
  "Came back": "Clients revenus",
  Cost: "Coût",
  "Cost:": "Coût :",
  Waiting: "En attente",
  "Not sent": "Non envoyés",
  Draft: "Brouillon",
  "Open draft": "Ouvrir le brouillon",
  "Stop the rest": "Arrêter les envois restants",
  "Try again.": "Réessayez.",
  "Could not load offers.": "Impossible de charger les offres.",
  Groups: "Groupes",
  "New group": "Nouveau groupe",
  "Edit group": "Modifier le groupe",
  "Guests who agreed to offers:": "Clients ayant accepté les offres :",
  "Delete {name}": "Supprimer {name}",
  "Text {name}": "Écrire à {name}",
  "Write a text": "Écrire un SMS",
  Campaigns: "Campagnes",
  "Count visits within": "Compter les visites sous",
  days: "jours",
  "Nothing sent yet. Choose a group above to write to.":
    "Rien n’a encore été envoyé. Choisissez un groupe ci-dessus.",
  "New guests": "Nouveaux clients",
  Regulars: "Habitués",
  VIPs: "VIP",
  "Not seen lately": "Pas revenus depuis un moment",
  "Birthday this month": "Anniversaire ce mois-ci",
  "Draft saved": "Brouillon enregistré",
  "Your texts are on the way": "Vos SMS sont en route",
  "Text an offer": "Envoyer une offre par SMS",
  "Only guests who agreed to offers get it.":
    "Seuls les clients ayant accepté les offres la reçoivent.",
  "Save draft": "Enregistrer le brouillon",
  "Send for {cost}": "Envoyer pour {cost}",
  Send: "Envoyer",
  "Who gets it": "Destinataires",
  "Days without a visit": "Jours sans visite",
  "Spent at least (GHS)": "Dépense minimale (GHS)",
  Message: "Message",
  "Write {name} for the guest's first name. Your restaurant's name and a link to stop offers are always added.":
    "Écrivez {name} pour le prénom du client. Le nom de votre restaurant et un lien pour arrêter les offres sont toujours ajoutés.",
  "Write a message to see what it costs.":
    "Écrivez un message pour voir son coût.",
  "Working out the cost…": "Calcul du coût…",
  "Guests:": "Clients :",
  "Texts:": "SMS :",
  "Nobody in this group has agreed to offers yet.":
    "Personne dans ce groupe n’a encore accepté les offres.",
  "A long message, an emoji or some special letters make one message cost as much as several texts.":
    "Un long message, un emoji ou certaines lettres spéciales font payer un message comme plusieurs SMS.",
  "Texts go out between {from}:00 and {to}:00. Later ones wait for the morning.":
    "Les SMS partent entre {from} h et {to} h. Les suivants attendent le matin.",
  "No discount code": "Aucun code de remise",
  "Discount code": "Code de remise",
  "Guests give the code at the till. Codes don't work on QR orders yet.":
    "Les clients donnent le code à la caisse. Les codes ne marchent pas encore pour les commandes QR.",
  "At least this many visits": "Nombre minimum de visites",
  "At most this many visits": "Nombre maximum de visites",
  "Visited in the last (days)": "Venus dans les derniers (jours)",
  "Check the numbers.": "Vérifiez les nombres.",
  "Fill in only what matters. Guests must match everything you choose.":
    "Remplissez seulement ce qui compte. Les clients doivent répondre à tous vos choix.",
  "Has ordered any of these": "A commandé l’un de ces articles",
  "Follows any of these diets": "Suit l’un de ces régimes",
  "A guest's diet is known only once they confirm their phone number on a QR order.":
    "Le régime d’un client n’est connu qu’après confirmation de son numéro lors d’une commande QR.",
  "Write a message first.": "Écrivez d’abord un message.",
  "Choose who is in the group.": "Choisissez qui fait partie du groupe.",
  "Choose a discount code, or take {code} out of the message.":
    "Choisissez un code de remise, ou retirez {code} du message.",
  "That discount code isn't active. Turn it on in Discounts first.":
    "Ce code de remise n’est pas actif. Activez-le d’abord dans Remises.",
  "Only {name} and {code} can go in curly brackets.":
    "Seuls {name} et {code} peuvent être entre accolades.",
  "Offers can't be sent until Ovaal sets the price of a text.":
    "Les offres ne peuvent pas être envoyées tant qu’Ovaal n’a pas fixé le prix d’un SMS.",
  "Automatic messages": "Messages automatiques",
  "Could not load automatic messages.":
    "Impossible de charger les messages automatiques.",
  Welcome: "Bienvenue",
  "A couple of hours after a guest's first visit.":
    "Quelques heures après la première visite d’un client.",
  "Birthday offer": "Offre d’anniversaire",
  "On the guest's birthday, if they agreed to share it.":
    "Le jour de l’anniversaire du client, s’il a accepté de le communiquer.",
  "We miss you": "Vous nous manquez",
  "When a guest hasn't visited for a while.":
    "Quand un client n’est pas venu depuis un moment.",
  "This message is on": "Ce message est activé",
  "Saved. This message is off": "Enregistré. Ce message est désactivé",
  "Turn on": "Activer",
  "Save, but keep off": "Enregistrer sans activer",
  "Save, at {cost} per guest": "Enregistrer, à {cost} par client",
  "Turn on, at {cost} per guest": "Activer, à {cost} par client",
  "Counts from when you turn this on. To reach guests who are already away, text the Not seen lately group.":
    "Compte à partir de l’activation. Pour joindre les clients déjà absents, écrivez au groupe Pas revenus depuis un moment.",
  "Texts per guest:": "SMS par client :",
  "Guests a month, about:": "Clients par mois, environ :",
  "Cost a month, about:": "Coût par mois, environ :",
  On: "Activé",
  "Set up": "Configurer",
  "The price of a text went up. Open this and save it to carry on at the new price.":
    "Le prix d’un SMS a augmenté. Ouvrez ce message et enregistrez-le pour continuer au nouveau prix.",
  "Its discount code isn't active, so nothing is sent.":
    "Son code de remise n’est pas actif, donc rien n’est envoyé.",
  "The price of a text has changed. Check it, then try again.":
    "Le prix d’un SMS a changé. Vérifiez-le, puis réessayez.",
  "Choose from 14 to 365 days.": "Choisissez entre 14 et 365 jours.",
  Birthday: "Anniversaire",
  Day: "Jour",
  Month: "Mois",
  "Change birthday": "Modifier l’anniversaire",
  "Ask first, and save it only if they agree to a birthday offer by text.":
    "Demandez d’abord, et n’enregistrez qu’avec leur accord pour recevoir une offre d’anniversaire par SMS.",
}

function readLanguage(): Language {
  if (typeof window === "undefined") return "en"
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "fr" ? "fr" : "en"
  } catch {
    return "en"
  }
}

type LanguageContextValue = {
  language: Language
  setLanguage: (language: Language) => void
  t: (english: string) => string
  locale: string
}

const LanguageContext = createContext<LanguageContextValue>({
  language: "en",
  setLanguage: () => undefined,
  t: (english) => english,
  locale: "en-GH",
})

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(readLanguage)

  useEffect(() => {
    document.documentElement.lang = language
    try {
      window.localStorage.setItem(STORAGE_KEY, language)
    } catch {
      // The preference still applies for this session if storage is blocked.
    }
  }, [language])

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      t: (english) =>
        language === "fr" ? (french[english] ?? english) : english,
      locale: language === "fr" ? "fr-FR" : "en-GH",
    }),
    [language]
  )

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  return useContext(LanguageContext)
}
