import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';

const page = f => lazy(f);
const Home = page(() => import('./pages/Home.jsx'));
const Alumni = page(() => import('./pages/Alumni.jsx'));
const History = page(() => import('./pages/History.jsx'));
const Leaders = page(() => import('./pages/Leaders.jsx'));
const Scholarship = page(() => import('./pages/Scholarship.jsx'));
const Membership = page(() => import('./pages/Membership.jsx'));
const Reports = page(() => import('./pages/Reports.jsx'));
const Directory = page(() => import('./pages/Directory.jsx'));
const Events = page(() => import('./pages/Events.jsx'));
const Notice = page(() => import('./pages/Notice.jsx'));
const Gallery = page(() => import('./pages/Gallery.jsx'));
const Upload = page(() => import('./pages/Upload.jsx'));
const Contact = page(() => import('./pages/Contact.jsx'));
const Register = page(() => import('./pages/Register.jsx'));
const Login = page(() => import('./pages/Login.jsx'));
const Dashboard = page(() => import('./pages/Dashboard.jsx'));
const Chat = page(() => import('./pages/Chat.jsx'));
const Group = page(() => import('./pages/Group.jsx'));
const Profile = page(() => import('./pages/Profile.jsx'));
const NotFound = page(() => import('./pages/NotFound.jsx'));

export default function App() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="alumni" element={<Alumni />} />
          <Route path="history" element={<History />} />
          <Route path="leaders" element={<Leaders />} />
          <Route path="scholarship" element={<Scholarship />} />
          <Route path="membership" element={<Membership />} />
          <Route path="reports" element={<Reports />} />
          <Route path="directory" element={<Directory />} />
          <Route path="events" element={<Events />} />
          <Route path="notice" element={<Notice />} />
          <Route path="gallery" element={<Gallery />} />
          <Route path="upload" element={<Upload />} />
          <Route path="contact" element={<Contact />} />
          <Route path="register" element={<Register />} />
          <Route path="login" element={<Login />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="chat" element={<Chat />} />
          <Route path="group" element={<Group />} />
          <Route path="profile/:id" element={<Profile />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
