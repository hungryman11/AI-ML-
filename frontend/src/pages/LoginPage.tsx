import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../lib/authStore';
import { Shield, Eye, EyeOff, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const { login, isLoading } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(email, password);
      toast.success('Welcome back');
      navigate('/dashboard');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Login failed. Check your credentials.';
      setError(msg);
    }
  };

  return (
    <div className="min-h-screen bg-ink flex items-center justify-center px-4"
      style={{
        backgroundImage: `
          linear-gradient(rgba(0,212,170,0.03) 1px, transparent 1px),
          linear-gradient(90deg, rgba(0,212,170,0.03) 1px, transparent 1px)`,
        backgroundSize: '40px 40px'
      }}>

      {/* Glow */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-accent/5 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-sm animate-fade-up">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-gradient-to-br from-accent to-blue-brand rounded-2xl mb-4 shadow-lg shadow-accent/20">
            <Shield size={28} className="text-ink" />
          </div>
          <h1 className="font-display font-black text-2xl text-white tracking-tight">
            i<span className="text-accent">Track</span>
          </h1>
          <p className="text-muted text-xs mt-1 font-display tracking-widest uppercase">AML / KYC Platform</p>
          <div className="inline-flex items-center gap-2 mt-3 px-3 py-1 bg-accent/8 border border-accent/20 rounded-full">
            <div className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse-slow" />
            <span className="text-accent text-[10px] font-display font-bold tracking-widest">CBN APPROVED · NFIU COMPLIANT</span>
          </div>
        </div>

        {/* Card */}
        <div className="bg-panel border border-border rounded-2xl p-6 shadow-2xl">
          <h2 className="font-display font-bold text-white text-base mb-1">Sign in to your account</h2>
          <p className="text-muted text-xs mb-6">Authorised personnel only — all access is logged</p>

          {error && (
            <div className="flex items-center gap-2 bg-warn/10 border border-warn/30 rounded-lg px-3 py-2.5 mb-4">
              <AlertCircle size={14} className="text-warn flex-shrink-0" />
              <span className="text-warn text-xs">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-display font-semibold text-text-base mb-1.5 tracking-wide uppercase">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                placeholder="officer@infinitybank.ng"
                className="w-full bg-ink border border-border rounded-lg px-3 py-2.5 text-white text-sm placeholder-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 transition-colors"
              />
            </div>

            <div>
              <label className="block text-[11px] font-display font-semibold text-text-base mb-1.5 tracking-wide uppercase">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  className="w-full bg-ink border border-border rounded-lg px-3 py-2.5 pr-10 text-white text-sm placeholder-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-text-base transition-colors"
                >
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-accent hover:bg-accent-hover text-ink font-display font-bold text-sm py-3 rounded-lg transition-all duration-200 hover:shadow-lg hover:shadow-accent/25 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-4 pt-4 border-t border-border flex items-center justify-between">
            <span className="text-muted text-[10px]">Need access? Contact your admin</span>
            <span className="text-muted text-[10px]">v3.4.0</span>
          </div>
        </div>

        {/* Legal */}
        <p className="text-center text-muted text-[10px] mt-4 leading-relaxed">
          This system is monitored. Unauthorised access is a violation<br/>
          of CBN regulations and Nigerian Cybercrime Act 2015.
        </p>
      </div>
    </div>
  );
}
