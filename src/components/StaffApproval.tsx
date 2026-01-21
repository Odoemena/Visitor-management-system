import { useState, useEffect } from 'react';
import { usersApi, visitsApi } from '../utils/api';
import { CheckCircle, XCircle, Clock, Loader2, ArrowLeft, User } from 'lucide-react';
import { toast } from 'sonner';

interface Visit {
  id: string;
  status: string;
  created_at: string;
  purpose?: string;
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
    id: string;
    name: string;
  };
}

export function StaffApproval({ onBack }: { onBack: () => void }) {
  const [pendingVisits, setPendingVisits] = useState<Visit[]>([]);
  const [currentStaff, setCurrentStaff] = useState<{ id: string; name: string } | null>(null);
  const [email, setEmail] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [visitToReject, setVisitToReject] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const [loginLoading, setLoginLoading] = useState(false);
  const [visitsLoading, setVisitsLoading] = useState(false);

  // Load pending visits only when staff is logged in
  useEffect(() => {
    if (isLoggedIn && currentStaff) {
      loadPendingVisits();
      const interval = setInterval(loadPendingVisits, 3000); // Refresh every 3 seconds
      return () => clearInterval(interval);
    }
  }, [isLoggedIn, currentStaff]);

  // Login handler
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);

    try {
      const response = await usersApi.getByEmail(email);

      if (response.success && response.data && response.data.role === 'staff') {
        setCurrentStaff({ id: response.data.id, name: response.data.name });
        setIsLoggedIn(true);
        toast.success(`Welcome, ${response.data.name}`);
      } else {
        toast.error('Staff member not found or invalid role');
      }
    } catch (error) {
      console.error('Login error:', error);
      toast.error('Failed to login. Please try again.');
    } finally {
      setLoginLoading(false);
    }
  };

  // Load pending visits
  const loadPendingVisits = async () => {
    if (!currentStaff) return;
    setVisitsLoading(true);

    try {
      const response = await visitsApi.getAll({
        status: 'pending_approval',
        host_id: currentStaff.id,
      });

      if (response.success && response.data) {
        setPendingVisits(response.data);
      }
    } catch (error) {
      console.error('Failed to load visits:', error);
      toast.error('Failed to load pending visits');
    } finally {
      setVisitsLoading(false);
    }
  };

  // Approve visit
  const handleApprove = async (visitId: string) => {
    if (!currentStaff) return;

    try {
      const response = await visitsApi.approve(visitId, {
        approved_by_staff_id: currentStaff.id,
      });

      if (response.success) {
        setPendingVisits((prev) => prev.filter((v) => v.id !== visitId));
        toast.success('Visit approved successfully');
      } else {
        toast.error(response.error || 'Failed to approve visit');
      }
    } catch (error) {
      toast.error('Failed to approve visit');
    }
  };

  // Reject visit
  const handleReject = async (visitId: string, reason: string) => {
    if (!currentStaff) return;

    try {
      const response = await visitsApi.reject(visitId, {
        rejected_by_staff_id: currentStaff.id,
        rejection_reason: reason || 'No reason provided',
      });

      if (response.success) {
        setPendingVisits((prev) => prev.filter((v) => v.id !== visitId));
        toast.success('Visit rejected');
        setRejectModalOpen(false);
        setVisitToReject(null);
        setRejectionReason('');
      } else {
        toast.error(response.error || 'Failed to reject visit');
      }
    } catch (error) {
      toast.error('Failed to reject visit');
    }
  };

  const openRejectModal = (visitId: string) => {
    setVisitToReject(visitId);
    setRejectionReason('');
    setRejectModalOpen(true);
  };

  const formatTime = (timestamp: string) =>
    new Date(timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  // --- LOGIN FORM ---
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-50 to-blue-50 flex items-center justify-center p-8">
        <button
          onClick={onBack}
          className="fixed top-6 left-6 flex items-center gap-2 px-4 py-2 bg-white text-gray-700 rounded-lg shadow hover:bg-gray-50 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>

        <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-8">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <User className="w-8 h-8 text-purple-600" />
            </div>
            <h1 className="text-gray-900 mb-2">Staff Portal</h1>
            <p className="text-gray-600">Sign in to manage visit requests</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-gray-700 mb-2">Staff Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                placeholder="your.email@company.com"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full bg-purple-600 text-white py-3 rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loginLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Signing In...
                </>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-blue-800">
              <strong>Demo Accounts:</strong>
              <br />
              john@company.com
              <br />
              jane@company.com
            </p>
          </div>
        </div>
      </div>
    );
  }

  // --- STAFF DASHBOARD ---
  return (
    <div className="min-h-screen bg-gray-50">
      <button
        onClick={() => {
          setIsLoggedIn(false);
          setCurrentStaff(null);
          setEmail('');
        }}
        className="fixed top-6 left-6 z-50 flex items-center gap-2 px-4 py-2 bg-white text-gray-700 rounded-lg shadow hover:bg-gray-50 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Home
      </button>

      <div className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-6 py-6 flex items-center justify-between">
          <div>
            <h1 className="text-gray-900">Visit Approvals</h1>
            <p className="text-gray-600 mt-1">Welcome, {currentStaff?.name}</p>
          </div>
          <button
            onClick={() => {
              setIsLoggedIn(false);
              setCurrentStaff(null);
              setEmail('');
            }}
            className="px-4 py-2 text-gray-600 hover:text-gray-900 transition-colors"
          >
            Sign Out
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="bg-white rounded-lg shadow p-6 mb-8">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-yellow-100 rounded-full flex items-center justify-center">
              <Clock className="w-6 h-6 text-yellow-600" />
            </div>
            <div>
              <p className="text-gray-900">{pendingVisits.length}</p>
              <p className="text-gray-600">
                Pending Approval{pendingVisits.length !== 1 ? 's' : ''}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-gray-900">Pending Visit Requests</h2>
          </div>

          <div className="p-6">
            {visitsLoading && pendingVisits.length === 0 ? (
              <div className="text-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-purple-600 mx-auto mb-3" />
                <p className="text-gray-600">Loading...</p>
              </div>
            ) : pendingVisits.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <CheckCircle className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>No pending approvals</p>
                <p className="mt-2">You're all caught up!</p>
              </div>
            ) : (
              <div className="space-y-4">
                {pendingVisits.map((visit) => (
                  <div
                    key={visit.id}
                    className="border-2 border-yellow-200 bg-yellow-50 rounded-lg p-6"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex-1">
                        <h3 className="text-gray-900 mb-2">
                          {visit.visitor?.name || 'Unknown Visitor'}
                        </h3>

                        <div className="grid grid-cols-2 gap-4 text-gray-700">
                          <div>
                            <p>
                              <span className="text-gray-600">Company:</span>{' '}
                              {visit.visitor?.company || 'N/A'}
                            </p>
                            <p>
                              <span className="text-gray-600">Phone:</span>{' '}
                              {visit.visitor?.phone || 'N/A'}
                            </p>
                            <p>
                              <span className="text-gray-600">Email:</span>{' '}
                              {visit.visitor?.email || 'N/A'}
                            </p>
                          </div>
                          <div>
                            <p>
                              <span className="text-gray-600">Visit Type:</span>{' '}
                              {visit.visit_type?.name || 'N/A'}
                            </p>
                            <p>
                              <span className="text-gray-600">Requested:</span>{' '}
                              {formatTime(visit.created_at)}
                            </p>
                          </div>
                        </div>

                        {visit.purpose && (
                          <div className="mt-3 p-3 bg-white rounded border border-gray-200">
                            <p className="text-gray-600 mb-1">Purpose of Visit:</p>
                            <p className="text-gray-900">{visit.purpose}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <button
                        onClick={() => handleApprove(visit.id)}
                        className="flex-1 bg-green-600 text-white py-3 rounded-lg hover:bg-green-700 transition-colors flex items-center justify-center gap-2"
                      >
                        <CheckCircle className="w-5 h-5" />
                        Approve Visit
                      </button>
                      <button
                        onClick={() => openRejectModal(visit.id)}
                        className="flex-1 bg-red-600 text-white py-3 rounded-lg hover:bg-red-700 transition-colors flex items-center justify-center gap-2"
                      >
                        <XCircle className="w-5 h-5" />
                        Reject Visit
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {rejectModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-lg p-6 w-96">
            <h2 className="text-gray-900 mb-4">Reject Visit</h2>
            <p className="text-gray-600 mb-4">Please provide a reason for rejection:</p>
            <textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
              placeholder="Enter rejection reason"
            />
            <div className="flex justify-end mt-4">
              <button
                onClick={() => setRejectModalOpen(false)}
                className="px-4 py-2 text-gray-600 hover:text-gray-900 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (visitToReject) handleReject(visitToReject, rejectionReason);
                }}
                className="px-4 py-2 bg-red-600 text-white hover:bg-red-700 transition-colors"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
