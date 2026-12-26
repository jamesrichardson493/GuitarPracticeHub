import { Activity, Hand, Sparkles, Zap } from 'lucide-react';
import type { AppId } from '../types/hub';

interface AppIconProps {
  appId: AppId;
  className?: string;
}

export function AppIcon({ appId, className = 'h-5 w-5' }: AppIconProps) {
  switch (appId) {
    case 'thumbforge':
      return <Hand className={className} />;
    case 'funkpocket':
      return <Activity className={className} />;
    case 'flatpickforge':
      return <Zap className={className} />;
    case 'pentatonictarget':
      return <Sparkles className={className} />;
  }
}
