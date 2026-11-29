/**
 * NAVY ay internal routes (mounted under /navy/* in AppLayout, signed-in only).
 * The public QR page /navy/p/:id is declared at the top level of App.tsx (no sign-in).
 */
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import NavyHomePage from './NavyHomePage';
import NavyProfileSync from './NavyProfileSync';
import NavyParcelSync from './NavyParcelSync';
import NavyDriverLiveSync from './NavyDriverLiveSync';
import NavyRoleRoute from './NavyRoleRoute';
import NavyAppUpdateBanner from './app/NavyAppUpdateBanner';
import NavyAppInstallBanner from './app/NavyAppInstallBanner';
import NavyAppBackground from './app/NavyAppBackground';
import NavyFullScreenReminder from './app/NavyFullScreenReminder';
import { NavyLoader } from './ui/NavyUi';
// NAVY-CC-01: occupation survey (administrator only, server-checked).
import NavySurveyRoute from './survey/NavySurveyRoute';
import NavySurveySync, { NavySurveyBanner } from './survey/NavySurveySync';

const BecomePartnerPage = lazy(() => import('./partner/BecomePartnerPage'));
const PartnerRequestPage = lazy(() => import('./partner/PartnerRequestPage'));
const RequestStatusPage = lazy(() => import('./partner/RequestStatusPage'));
const GrocerPage = lazy(() => import('./partner/GrocerPage'));
const DriverPage = lazy(() => import('./partner/DriverPage'));
const MyQrPage = lazy(() => import('./partner/MyQrPage'));
const OperatorRequestsPage = lazy(() => import('./operator/OperatorRequestsPage'));
const OperatorRequestDetailPage = lazy(() => import('./operator/OperatorRequestDetailPage'));
const OperatorPartnersPage = lazy(() => import('./operator/OperatorPartnersPage'));
const OperatorSettingsPage = lazy(() => import('./operator/OperatorSettingsPage'));
const DriverDirectionPage = lazy(() => import('./partner/DriverDirectionPage'));
const PartnerChangePage = lazy(() => import('./partner/PartnerChangePage'));
const OperatorZonesPage = lazy(() => import('./operator/OperatorZonesPage'));
const OperatorDriversPage = lazy(() => import('./operator/OperatorDriversPage'));
const OperatorChangeDetailPage = lazy(() => import('./operator/OperatorChangeDetailPage'));
// Phase 2A: parcels
// Phase 2C2: sending = the client journey on the map
const ClientMapHome = lazy(() => import('./client/ClientMapHome'));
const ClientGrocerPage = lazy(() => import('./client/ClientGrocerPage'));
const MyParcelsPage = lazy(() => import('./parcel/MyParcelsPage'));
const ParcelDetailPage = lazy(() => import('./parcel/ParcelDetailPage'));
const GrocerParcelsPage = lazy(() => import('./parcel/GrocerParcelsPage'));
const DriverOffersPage = lazy(() => import('./parcel/DriverOffersPage'));
const DriverCoursesPage = lazy(() => import('./parcel/DriverCoursesPage'));
const OperatorParcelsPage = lazy(() => import('./operator/OperatorParcelsPage'));
const OperatorPaymentsPage = lazy(() => import('./operator/OperatorPaymentsPage'));
// Phase 3B: guided set-up of the Android app (screen-off position, call-like offers)
const NavyAppSetupPage = lazy(() => import('./app/NavyAppSetupPage'));
const SurveyHomePage = lazy(() => import('./survey/SurveyHomePage'));
const SurveyNewPage = lazy(() => import('./survey/SurveyNewPage'));
const SurveyTapPage = lazy(() => import('./survey/SurveyTapPage'));
const SurveyEndPage = lazy(() => import('./survey/SurveyEndPage'));
const SurveyMapPage = lazy(() => import('./survey/SurveyMapPage'));
const SurveyHistoryPage = lazy(() => import('./survey/SurveyHistoryPage'));

export default function NavyRoutes() {
  return (
    <>
      <NavyProfileSync />
      <NavyParcelSync />
      <NavyDriverLiveSync />
      <NavyAppUpdateBanner />
      <NavyFullScreenReminder />
      <NavyAppInstallBanner />
      <NavyAppBackground />
      <NavySurveySync />
      <NavySurveyBanner />
      <Suspense fallback={<NavyLoader />}>
        <Routes>
          <Route index element={<NavyHomePage />} />
          <Route path="devenir" element={<BecomePartnerPage />} />
          <Route path="devenir/:kind" element={<PartnerRequestPage />} />
          <Route path="demande/:kind" element={<RequestStatusPage />} />
          <Route path="epicerie" element={<NavyRoleRoute role="epicier"><GrocerPage /></NavyRoleRoute>} />
          <Route path="vehicule" element={<NavyRoleRoute role="chauffeur"><DriverPage /></NavyRoleRoute>} />
          <Route path="qr" element={<NavyRoleRoute role="partenaire"><MyQrPage /></NavyRoleRoute>} />
          <Route path="direction" element={<NavyRoleRoute role="chauffeur"><DriverDirectionPage /></NavyRoleRoute>} />
          <Route path="modifier/:kind" element={<NavyRoleRoute role="partenaire"><PartnerChangePage /></NavyRoleRoute>} />
          <Route path="operatrice/demandes" element={<NavyRoleRoute role="operatrice"><OperatorRequestsPage /></NavyRoleRoute>} />
          <Route path="operatrice/demandes/:id" element={<NavyRoleRoute role="operatrice"><OperatorRequestDetailPage /></NavyRoleRoute>} />
          <Route path="operatrice/partenaires" element={<NavyRoleRoute role="operatrice"><OperatorPartnersPage /></NavyRoleRoute>} />
          <Route path="operatrice/reglages" element={<NavyRoleRoute role="operatrice"><OperatorSettingsPage /></NavyRoleRoute>} />
          <Route path="operatrice/zones" element={<NavyRoleRoute role="operatrice"><OperatorZonesPage /></NavyRoleRoute>} />
          <Route path="operatrice/chauffeurs" element={<NavyRoleRoute role="operatrice"><OperatorDriversPage /></NavyRoleRoute>} />
          <Route path="operatrice/modifications/:id" element={<NavyRoleRoute role="operatrice"><OperatorChangeDetailPage /></NavyRoleRoute>} />
          <Route path="envoyer" element={<ClientMapHome startPanel="recipient" />} />
          <Route path="mon-epicerie" element={<ClientGrocerPage />} />
          <Route path="colis" element={<MyParcelsPage mode="sent" />} />
          <Route path="colis/:id" element={<ParcelDetailPage />} />
          <Route path="recevoir" element={<MyParcelsPage mode="received" />} />
          <Route path="epicier/colis" element={<NavyRoleRoute role="epicier"><GrocerParcelsPage /></NavyRoleRoute>} />
          <Route path="offres" element={<NavyRoleRoute role="chauffeur"><DriverOffersPage /></NavyRoleRoute>} />
          <Route path="courses" element={<NavyRoleRoute role="chauffeur"><DriverCoursesPage /></NavyRoleRoute>} />
          <Route path="operatrice/colis" element={<NavyRoleRoute role="operatrice"><OperatorParcelsPage /></NavyRoleRoute>} />
          <Route path="operatrice/paiements" element={<NavyRoleRoute role="operatrice"><OperatorPaymentsPage /></NavyRoleRoute>} />
          <Route path="reglages-appli" element={<NavyAppSetupPage />} />
          <Route path="releve" element={<NavySurveyRoute><SurveyHomePage /></NavySurveyRoute>} />
          <Route path="releve/nouveau" element={<NavySurveyRoute><SurveyNewPage /></NavySurveyRoute>} />
          <Route path="releve/pointage" element={<NavySurveyRoute><SurveyTapPage /></NavySurveyRoute>} />
          <Route path="releve/fin/:id" element={<NavySurveyRoute><SurveyEndPage /></NavySurveyRoute>} />
          <Route path="releve/carte" element={<NavySurveyRoute><SurveyMapPage /></NavySurveyRoute>} />
          <Route path="releve/historique" element={<NavySurveyRoute><SurveyHistoryPage /></NavySurveyRoute>} />
          <Route path="releve/*" element={<Navigate to="/navy/releve" replace />} />
          <Route path="*" element={<Navigate to="/navy" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
