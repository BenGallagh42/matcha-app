import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { setToken } from '@/api/token';

export default function AuthSuccessPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const hash = window.location.hash;
    const params = new URLSearchParams(hash.replace('#', '?'));
    const token = params.get('token');

    if (token) {
      setToken(token);
      window.location.href = '/browse';
    } else {
      navigate('/login?error=OAuthFailed', { replace: true });
    }
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg">
      <p className="text-sm text-stone animate-pulse">Authenticating with 42 Intra...</p>
    </div>
  );
}
