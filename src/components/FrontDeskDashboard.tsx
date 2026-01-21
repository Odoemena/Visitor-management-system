import { useState, useEffect } from 'react';
import { dashboardApi, visitsApi } from '../utils/api';
import { Clock, CheckCircle, XCircle, Users, AlertCircle, Loader2, Eye, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';

interface Visit {
  id: string;
  status: string;
  created_at: string;
  visitor?: {
    name: string;
    email: string;
    phone: string;
    company: string;
  };
  visit_type?: {
    name: string;
  };
  host_staff?: {
    name: string;
    department: string;
  };
  purpose: string;
  check_in_time?: string;
  check_out_time?: string;
}

interface DashboardStats {
  pending_approval: number;
  checked_in: number;
  in_progress: number;
  completed: number;
  rejected: number;
  total_today: number;
}

export function FrontDeskDashboard({ onBack }: { onBack: () => void }) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [selectedTab, setSelectedTab] = useState<'pending' | 'all'>('pending');
  const [statusFilter, setStatusFilter] = useState('all');
  const [pendingVisits, setPendingVisits] = useState<Visit[]>([]);
  const [allVisits, setAllVisits] = useState<Visit[]>([]);

  useEffect(() => {
    loadDashboard();
    const interval = setInterval(loadDashboard, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    loadAllVisits();
  }, [selectedTab, statusFilter]);

  const loadDashboard = async () => {
    setError(null);
    const response = await dashboardApi.getFrontDesk();
    
    if (response.success && response.data) {
      setStats(response.data.stats);
      setPendingVisits(response.data.pending_visits || []);
      setVisits(response.data.pending_visits || []);
    } else {
      console.error('Failed to load dashboard:', response.error);
      setError(response.error || 'Failed to load dashboard data');
    }
    
    setLoading(false);
  };

  const loadAllVisits = async () => {
    if (selectedTab !== 'all') return;
    
    const today = new Date().toISOString().split('T')[0];
    const filters: any = { date: today };
    
    if (statusFilter && statusFilter !== 'all') {
      filters.status = statusFilter;
    }
    
    const response = await visitsApi.getAll(filters);
    
    if (response.success && response.data) {
      setAllVisits(response.data);
    }
  };

  const handleCheckOut = async (visitId: string) => {
    const response = await visitsApi.checkout(visitId);
    
    if (response.success) {
      loadDashboard();
      toast.success('Visitor checked out successfully');
    } else {
      toast.error(response.error || 'Failed to check out visitor');
    }
  };

  const formatTime = (timestamp?: string) => {
    if (!timestamp) return 'N/A';
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDate = (timestamp?: string) => {
    if (!timestamp) return 'N/A';
    return new Date(timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusBadge = (status: string) => {
    const badges: Record<string, { color: string; text: string; icon: any }> = {
      pending_approval: { color: 'bg-yellow-100 text-yellow-800', text: 'Pending', icon: Clock },
      approved: { color: 'bg-blue-100 text-blue-800', text: 'Approved', icon: CheckCircle },
      rejected: { color: 'bg-red-100 text-red-800', text: 'Rejected', icon: XCircle },
      checked_in: { color: 'bg-green-100 text-green-800', text: 'Checked In', icon: CheckCircle },
      completed: { color: 'bg-gray-100 text-gray-800', text: 'Completed', icon: CheckCircle },
    };

    const badge = badges[status] || { color: 'bg-gray-100 text-gray-800', text: status, icon: AlertCircle };
    const Icon = badge.icon;

    return (
      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${badge.color}`}>
        <Icon className="w-4 h-4" />
        {badge.text}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Back Button */}
      <button
        onClick={onBack}
        className="fixed top-6 left-6 z-50 flex items-center gap-2 px-4 py-2 bg-white text-gray-700 rounded-lg shadow hover:bg-gray-50 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Home
      </button>

      {/* Header */}
      <div className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <h1 className="text-gray-900">Front Desk Dashboard</h1>
          <p className="text-gray-600 mt-1">Monitor and manage visitor check-ins</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Pending</p>
              <Clock className="w-5 h-5 text-yellow-600" />
            </div>
            <p className="text-gray-900">{stats?.pending_approval || 0}</p>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Checked In</p>
              <CheckCircle className="w-5 h-5 text-green-600" />
            </div>
            <p className="text-gray-900">{stats?.checked_in || 0}</p>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">In Progress</p>
              <Users className="w-5 h-5 text-blue-600" />
            </div>
            <p className="text-gray-900">{stats?.in_progress || 0}</p>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Completed</p>
              <CheckCircle className="w-5 h-5 text-gray-600" />
            </div>
            <p className="text-gray-900">{stats?.completed || 0}</p>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Rejected</p>
              <XCircle className="w-5 h-5 text-red-600" />
            </div>
            <p className="text-gray-900">{stats?.rejected || 0}</p>
          </div>

          <div className="bg-blue-600 text-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="opacity-90">Total Today</p>
              <Users className="w-5 h-5 opacity-90" />
            </div>
            <p>{stats?.total_today || 0}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg shadow">
          <div className="border-b border-gray-200">
            <div className="flex">
              <button
                onClick={() => setSelectedTab('pending')}
                className={`px-6 py-4 border-b-2 transition-colors ${
                  selectedTab === 'pending'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-600 hover:text-gray-900'
                }`}
              >
                Pending Approvals ({pendingVisits.length})
              </button>
              <button
                onClick={() => setSelectedTab('all')}
                className={`px-6 py-4 border-b-2 transition-colors ${
                  selectedTab === 'all'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-600 hover:text-gray-900'
                }`}
              >
                All Visits Today
              </button>
            </div>
          </div>

          {/* Pending Visits Tab */}
          {selectedTab === 'pending' && (
            <div className="p-6">
              {pendingVisits.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Clock className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No pending approvals</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {pendingVisits.map((visit) => (
                    <div
                      key={visit.id}
                      className="border border-gray-200 rounded-lg p-4 hover:border-blue-300 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="text-gray-900">{visit.visitor?.name || 'Unknown'}</h3>
                            {getStatusBadge(visit.status)}
                          </div>
                          
                          <div className="grid grid-cols-2 gap-4 text-gray-600">
                            <div>
                              <p>Company: {visit.visitor?.company || 'N/A'}</p>
                              <p>Phone: {visit.visitor?.phone || 'N/A'}</p>
                              <p>Email: {visit.visitor?.email || 'N/A'}</p>
                            </div>
                            <div>
                              <p>Visit Type: {visit.visit_type?.name || 'N/A'}</p>
                              <p>Host: {visit.host_staff?.name || 'N/A'} ({visit.host_staff?.department || 'N/A'})</p>
                              <p>Requested: {formatTime(visit.created_at)}</p>
                            </div>
                          </div>

                          {visit.purpose && (
                            <p className="mt-2 text-gray-600">
                              <span className="text-gray-900">Purpose:</span> {visit.purpose}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* All Visits Tab */}
          {selectedTab === 'all' && (
            <div className="p-6">
              <div className="mb-4">
                <label className="block text-gray-700 mb-2">Filter by Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending_approval">Pending Approval</option>
                  <option value="approved">Approved</option>
                  <option value="checked_in">Checked In</option>
                  <option value="completed">Completed</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              {allVisits.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Users className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No visits found</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-4 py-3 text-left text-gray-700">Visitor</th>
                        <th className="px-4 py-3 text-left text-gray-700">Company</th>
                        <th className="px-4 py-3 text-left text-gray-700">Visit Type</th>
                        <th className="px-4 py-3 text-left text-gray-700">Host</th>
                        <th className="px-4 py-3 text-left text-gray-700">Status</th>
                        <th className="px-4 py-3 text-left text-gray-700">Check In</th>
                        <th className="px-4 py-3 text-left text-gray-700">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {allVisits.map((visit) => (
                        <tr key={visit.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 text-gray-900">{visit.visitor?.name || 'Unknown'}</td>
                          <td className="px-4 py-3 text-gray-600">{visit.visitor?.company || 'N/A'}</td>
                          <td className="px-4 py-3 text-gray-600">{visit.visit_type?.name || 'N/A'}</td>
                          <td className="px-4 py-3 text-gray-600">{visit.host_staff?.name || 'N/A'}</td>
                          <td className="px-4 py-3">{getStatusBadge(visit.status)}</td>
                          <td className="px-4 py-3 text-gray-600">{formatTime(visit.check_in_time)}</td>
                          <td className="px-4 py-3">
                            <div className="flex gap-2">
                              <button
                                onClick={() => setSelectedVisit(visit)}
                                className="p-2 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                                title="View Details"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {visit.status === 'checked_in' && (
                                <button
                                  onClick={() => handleCheckOut(visit.id)}
                                  className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                                >
                                  Check Out
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Visit Details Modal */}
      {selectedVisit && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-gray-900">Visit Details</h2>
            </div>
            
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-gray-600 mb-1">Visitor Name</p>
                  <p className="text-gray-900">{selectedVisit.visitor?.name || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Company</p>
                  <p className="text-gray-900">{selectedVisit.visitor?.company || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Email</p>
                  <p className="text-gray-900">{selectedVisit.visitor?.email || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Phone</p>
                  <p className="text-gray-900">{selectedVisit.visitor?.phone || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Visit Type</p>
                  <p className="text-gray-900">{selectedVisit.visit_type?.name || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Host</p>
                  <p className="text-gray-900">{selectedVisit.host_staff?.name || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Status</p>
                  <div className="mt-1">{getStatusBadge(selectedVisit.status)}</div>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Created</p>
                  <p className="text-gray-900">{formatDate(selectedVisit.created_at)}</p>
                </div>
                {selectedVisit.check_in_time && (
                  <div>
                    <p className="text-gray-600 mb-1">Check In Time</p>
                    <p className="text-gray-900">{formatDate(selectedVisit.check_in_time)}</p>
                  </div>
                )}
                {selectedVisit.check_out_time && (
                  <div>
                    <p className="text-gray-600 mb-1">Check Out Time</p>
                    <p className="text-gray-900">{formatDate(selectedVisit.check_out_time)}</p>
                  </div>
                )}
              </div>

              {selectedVisit.purpose && (
                <div>
                  <p className="text-gray-600 mb-1">Purpose</p>
                  <p className="text-gray-900">{selectedVisit.purpose}</p>
                </div>
              )}
            </div>

            <div className="p-6 border-t border-gray-200">
              <button
                onClick={() => setSelectedVisit(null)}
                className="w-full bg-gray-200 text-gray-700 py-2 rounded-lg hover:bg-gray-300 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}