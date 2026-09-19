import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { setToken } from '@/api/token';

export default function AuthSuccessPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    const token = searchParams.get('token');
    if (token) {
      setToken(token);
      window.location.href = '/browse';
    } else {
      navigate('/login?error=OAuthFailed', { replace: true });
    }
  }, [searchParams, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg">
      <p className="text-sm text-stone animate-pulse">Authenticating with 42 Intra...</p>
    </div>
  );
}
