import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./Layout";
import Welcome from "../features/welcome/Welcome";
import Start from "../features/onboarding/Start";
import Review from "../features/onboarding/Review";
import Questions from "../features/onboarding/Questions";
import Discover from "../features/discover/Discover";
import FounderPage from "../features/discover/FounderPage";
import Compose from "../features/compose/Compose";
import Outreach from "../features/outreach/Outreach";
import Startups from "../features/startups/Startups";
import MyProfile from "../features/profile/MyProfile";
import Settings from "../features/settings/Settings";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Welcome />} />
        <Route path="start" element={<Start />} />
        <Route path="start/review" element={<Review />} />
        <Route path="start/questions" element={<Questions />} />
        <Route path="discover" element={<Discover />} />
        <Route path="founder/:id" element={<FounderPage />} />
        <Route path="compose/:id" element={<Compose />} />
        <Route path="outreach" element={<Outreach />} />
        <Route path="startups" element={<Startups />} />
        <Route path="profile" element={<MyProfile />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
