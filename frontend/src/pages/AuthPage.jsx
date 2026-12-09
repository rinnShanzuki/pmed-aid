import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useGoogleLogin } from '@react-oauth/google';
import axios from 'axios';
import ThemeToggle from '../components/common/ThemeToggle';
import { validateEmail } from '../utils/validation';
import '../styles/auth.css';

function getPostLoginDestination(role, from, roleRedirects) {
  const roleRoot = roleRedirects[role];
  if (from && roleRoot && (from === roleRoot || from.startsWith(`${roleRoot}/`))) {
    return from;
  }
  return roleRoot || '/';
}

export default function AuthPage() {
  const { login, googleAuth, ROLE_REDIRECTS } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [showLoginPass, setShowLoginPass] = useState(false);

  const from = location.state?.from?.pathname || null;

  const loginGoogle = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      try {
        setLoginLoading(true);
        const { data: userInfo } = await axios.get(
          'https://www.googleapis.com/oauth2/v3/userinfo',
          { headers: { Authorization: `Bearer ${tokenResponse.access_token}` } }
        );

        const user = await googleAuth({
          google_id: userInfo.sub,
          email: userInfo.email,
          first_name: userInfo.given_name,
          last_name: userInfo.family_name,
        });
        const dest = getPostLoginDestination(user.role, from, ROLE_REDIRECTS);
        navigate(dest, { replace: true });
      } catch (err) {
        setLoginError(err.response?.data?.message || 'Google authentication failed.');
      } finally {
        setLoginLoading(false);
      }
    },
    onError: () => {
      setLoginError('Google authentication failed.');
    },
  });

  function handleLoginChange(e) {
    setLoginForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setLoginError('');
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    const emailErr = validateEmail(loginForm.email);
    if (emailErr) {
      setLoginError(emailErr);
      return;
    }
    if (!loginForm.password || !loginForm.password.trim()) {
      setLoginError('Please enter your password.');
      return;
    }
    setLoginLoading(true);
    try {
      const user = await login(loginForm.email.trim().toLowerCase(), loginForm.password);
      const dest = getPostLoginDestination(user.role, from, ROLE_REDIRECTS);
      navigate(dest, { replace: true });
    } catch (err) {
      setLoginError(err.response?.data?.message || 'Login failed. Please try again.');
    } finally {
      setLoginLoading(false);
    }
  }

  return (
    <div className="auth-root">
      <div className="auth-theme-toggle-wrap"><ThemeToggle /></div>
      <div className="auth-container auth-slider">
        {/* ─── Login Form Panel ─── */}
        <div className="auth-form-panel auth-panel-login">
          <div className="auth-card">
            <div className="auth-mobile-header">
              <div className="auth-mobile-logo">
                <img src="/pmed-logo.png" alt="PMed-Aid Logo" />
              </div>
              <h1 className="auth-mobile-title">PMed-Aid</h1>
              <p className="auth-mobile-subtitle">Hospital &amp; Medication Management</p>
            </div>

            <div className="auth-desktop-title" style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
              <h2 style={{ textAlign: 'center' }}>Sign in to your account</h2>
            </div>

            {loginError && <div className="auth-error">{loginError}</div>}
            <form className="auth-form" onSubmit={handleLoginSubmit}>
              <div className="form-group">
                <div className="label-row"><label htmlFor="login-email">Email address</label></div>
                <div className="input-wrapper">
                  <input
                    type="email"
                    id="login-email"
                    name="email"
                    placeholder="Enter email"
                    value={loginForm.email}
                    onChange={handleLoginChange}
                    disabled={loginLoading}
                    required
                  />
                </div>
              </div>
              <div className="form-group">
                <div className="label-row"><label htmlFor="login-password">Password</label></div>
                <div className="input-wrapper">
                  <input
                    type={showLoginPass ? 'text' : 'password'}
                    id="login-password"
                    name="password"
                    placeholder="Enter Password"
                    value={loginForm.password}
                    onChange={handleLoginChange}
                    disabled={loginLoading}
                    required
                  />
                  <button
                    type="button"
                    className="toggle-pass"
                    onClick={() => setShowLoginPass(!showLoginPass)}
                    tabIndex="-1"
                  >
                    {showLoginPass ? (
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"></path>
                        <line x1="1" y1="1" x2="23" y2="23"></line>
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                        <circle cx="12" cy="12" r="3"></circle>
                      </svg>
                    )}
                  </button>
                </div>
              </div>
              <div className="form-options">
                <label className="checkbox-label">
                  <input type="checkbox" required />
                  <span>I agree to the Terms and Conditions</span>
                </label>
              </div>
              <button type="submit" className="btn-primary" disabled={loginLoading}>
                {loginLoading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
            <div className="auth-social-login">
              <p>Or continue with</p>
              <button className="btn-google" type="button" onClick={() => loginGoogle()} disabled={loginLoading}>
                <svg viewBox="0 0 24 24" width="20" height="20">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
                Sign In with Google
              </button>
            </div>
          </div>
        </div>

        {/* ─── Brand Overlay Panel ─── */}
        <div className="auth-overlay-container">
          <div className="auth-wave-edge">
            <div className="wave-layer wave-layer-1">
              <svg viewBox="0 0 60 600" preserveAspectRatio="none">
                <path fill="#ffffff" d="M60,0 C30,40 0,60 20,100 C40,140 10,160 30,200 C50,240 20,260 40,300 C60,340 20,360 40,400 C60,440 10,460 30,500 C50,540 20,560 40,600 L60,600 Z" />
              </svg>
            </div>
            <div className="wave-layer wave-layer-2">
              <svg viewBox="0 0 60 600" preserveAspectRatio="none">
                <path fill="rgba(255,255,255,0.55)" d="M60,0 C20,50 -10,75 15,115 C40,155 -5,175 25,215 C55,255 15,275 35,315 C55,355 15,375 35,415 C55,455 -5,475 25,515 C55,555 15,575 35,600 L60,600 Z" />
              </svg>
            </div>
            <div className="wave-layer wave-layer-3">
              <svg viewBox="0 0 60 600" preserveAspectRatio="none">
                <path fill="rgba(255,255,255,0.3)" d="M60,0 C10,60 -20,90 10,130 C40,170 -20,190 20,230 C60,270 10,290 30,330 C50,370 10,390 30,430 C50,470 -20,490 20,530 C60,570 10,590 30,600 L60,600 Z" />
              </svg>
            </div>
          </div>
          <div className="auth-overlay">
            <div className="auth-overlay-panel auth-overlay-right">
              <div className="auth-brand-inner">
                <h1 className="auth-brand-welcome">Welcome to</h1>
                <div className="auth-logo">
                  <img src="/pmed-logo.png" alt="PMed-Aid Logo" style={{ width: '80px', height: '80px', objectFit: 'contain' }} />
                </div>
                <h2 className="auth-brand-name">PMed-Aid</h2>
                <p className="auth-brand-tagline">Manage hospital operations, track patient medications, and coordinate clinical care in one unified platform.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
