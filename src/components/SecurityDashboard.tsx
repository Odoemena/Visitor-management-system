import { useState, useEffect } from 'react';
import { dashboardApi } from '../utils/api';
import { Shield, Users, Clock, CheckCircle, AlertTriangle, Loader2, ArrowLeft } from 'lucide-react';

interface Visit {
  id: string;
  check_in_time: string;
  visitor?: {
    name: string;
    company: string;
    phone: string;
  };
  visit_type?: {
    name: string;
  };
  host_staff?: {
    name: string;
    department: string;
  };
}

interface SecurityStats {
  currently_on_site: number;
  total_today: number;
  checked_in: number;
  completed: number;
  rejected: number;
}

export function SecurityDashboard({ onBack }: { onBack: () => void }) {
  const [stats, setStats] = useState<SecurityStats | null>(null);
  const [currentVisitors, setCurrentVisitors] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboard();
    const interval = setInterval(loadDashboard, 3000); // Refresh every 3 seconds

    return () => clearInterval(interval);
  }, []);

  const loadDashboard = async () => {
    const response = await dashboardApi.getSecurity();
    
    if (response.success && response.data) {
      setStats(response.data.stats);
      setCurrentVisitors(response.data.current_visitors || []);
    }
    setLoading(false);
  };

  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const calculateDuration = (checkInTime: string) => {
    const checkIn = new Date(checkInTime);
    const now = new Date();
    const durationMs = now.getTime() - checkIn.getTime();
    const minutes = Math.floor(durationMs / 60000);
    
    if (minutes < 60) {
      return `${minutes} min`;
    } else {
      const hours = Math.floor(minutes / 60);
      const remainingMinutes = minutes % 60;
      return `${hours}h ${remainingMinutes}m`;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Back Button */}
      <button
        onClick={onBack}
        className="fixed top-6 left-6 z-50 flex items-center gap-2 px-4 py-2 bg-gray-800 text-gray-300 rounded-lg shadow-lg hover:bg-gray-700 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Home
      </button>

      {/* Header */}
      <div className="bg-gray-800 shadow-lg">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <div className="flex items-center gap-3">
            <Shield className="w-8 h-8 text-blue-400" />
            <div>
              <h1>Security Dashboard</h1>
              <p className="text-gray-400 mt-1">Real-time visitor monitoring</p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          <div className="bg-gradient-to-br from-blue-600 to-blue-700 rounded-lg shadow-lg p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-blue-100">On Site Now</p>
              <Users className="w-6 h-6 text-blue-200" />
            </div>
            <p className="text-white">{stats?.currently_on_site || 0}</p>
          </div>

          <div className="bg-gray-800 rounded-lg shadow-lg p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-400">Total Today</p>
              <Users className="w-5 h-5 text-gray-500" />
            </div>
            <p className="text-white">{stats?.total_today || 0}</p>
          </div>

          <div className="bg-gray-800 rounded-lg shadow-lg p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-400">Checked In</p>
              <CheckCircle className="w-5 h-5 text-green-500" />
            </div>
            <p className="text-white">{stats?.checked_in || 0}</p>
          </div>

          <div className="bg-gray-800 rounded-lg shadow-lg p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-400">Completed</p>
              <CheckCircle className="w-5 h-5 text-gray-500" />
            </div>
            <p className="text-white">{stats?.completed || 0}</p>
          </div>

          <div className="bg-gray-800 rounded-lg shadow-lg p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-400">Rejected</p>
              <AlertTriangle className="w-5 h-5 text-red-500" />
            </div>
            <p className="text-white">{stats?.rejected || 0}</p>
          </div>
        </div>

        {/* Current Visitors */}
        <div className="bg-gray-800 rounded-lg shadow-lg">
          <div className="p-6 border-b border-gray-700">
            <div className="flex items-center justify-between">
              <h2 className="text-white">Visitors Currently On-Site</h2>
              <span className="px-3 py-1 bg-blue-600 text-white rounded-full">
                {currentVisitors.length}
              </span>
            </div>
          </div>

          <div className="p-6">
            {currentVisitors.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <Users className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>No visitors currently on-site</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-900 border-b border-gray-700">
                    <tr>
                      <th className="px-4 py-3 text-left text-gray-400">Visitor</th>
                      <th className="px-4 py-3 text-left text-gray-400">Company</th>
                      <th className="px-4 py-3 text-left text-gray-400">Visit Type</th>
                      <th className="px-4 py-3 text-left text-gray-400">Host</th>
                      <th className="px-4 py-3 text-left text-gray-400">Check In</th>
                      <th className="px-4 py-3 text-left text-gray-400">Duration</th>
                      <th className="px-4 py-3 text-left text-gray-400">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-700">
                    {currentVisitors.map((visit) => (
                      <tr key={visit.id} className="hover:bg-gray-750">
                        <td className="px-4 py-4">
                          <div>
                            <p className="text-white">{visit.visitor?.name || 'Unknown'}</p>
                            <p className="text-gray-400">{visit.visitor?.phone || 'N/A'}</p>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-gray-300">{visit.visitor?.company || 'N/A'}</td>
                        <td className="px-4 py-4 text-gray-300">{visit.visit_type?.name || 'N/A'}</td>
                        <td className="px-4 py-4">
                          <div>
                            <p className="text-gray-300">{visit.host_staff?.name || 'N/A'}</p>
                            <p className="text-gray-500">{visit.host_staff?.department || ''}</p>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-gray-300">{formatTime(visit.check_in_time)}</td>
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2 text-gray-300">
                            <Clock className="w-4 h-4" />
                            {calculateDuration(visit.check_in_time)}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-900 text-green-300">
                            <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
                            On-Site
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Alert Info */}
        <div className="mt-8 bg-gray-800 border border-yellow-700 rounded-lg p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-yellow-500 flex-shrink-0 mt-1" />
            <div>
              <p className="text-white mb-2">Security Notice</p>
              <p className="text-gray-400">
                This dashboard provides real-time monitoring of all visitors on-site. All visitors must be escorted and wearing visible badges. 
                Report any unauthorized personnel immediately to the security desk.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}