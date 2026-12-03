import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useEffect, useMemo, useState } from "react";
import { useIntl } from 'react-intl';
import { useLanguage } from '@/i18n/LanguageProvider';
import { uploadWithProgress } from '@/lib/uploadWithProgress';
import { getMarketplaceUrl } from '@/lib/yaotuAuthRuntime';
import { 
  ApplicationStatus,
  ApprovalTimeline,
  createPersonalityReviewApi,
  PersonalityProfileCard,
  SupplementalMaterialsUpload 
} from "@replit/guide-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "../components/ui/label";
import { 
  CheckCircle, 
  Clock, 
  AlertCircle, 
  XCircle, 
  Download, 
  Upload, 
  FileText, 
  History 
} from "lucide-react";
import { useToast } from "../hooks/use-toast";
import { apiRequest } from "../lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import { getApprovedGuideLoginPath } from "@/lib/applicantContinuation";
import { 
  triggerLazyEvaluationForApprovedApplication,
  getUserGuideStatus 
} from "../lib/guideGenerationService";

interface ApplicationDetails {
  id: string;
  applicationStatus: "drafted" | "pending" | "needs_more_info" | "approved" | "rejected";
  createdAt: string;
  updatedAt: string;
  internalTags: string[];
  notes?: string;
}

interface ApprovalTimelineEntry {
  id: string | number;
  type: 'application_submitted' | 'admin_action' | 'user_response';
  timestamp: string;
  adminAction?: 'review' | 'approve' | 'reject' | 'require_more_info' | null;
  note?: string | null;
  userResponse?: any | null;
  adminName?: string;
}

export default function ViewApplicationStatusPage() {
  const { toast } = useToast();
  // The personality review card shared with the main site (guide-form), over this site's API client.
  const personalityReviewApi = useMemo(
    () => createPersonalityReviewApi((method, path, body) => apiRequest(method, path, body)),
    []
  );
  const [location, setLocation] = useLocation();
  const [lazyEvaluationTriggered, setLazyEvaluationTriggered] = useState(false);
  const intl = useIntl();
  const { locale } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  
  // 检查是否是提交后跳转过来的
  const isJustSubmitted = new URLSearchParams(location.split('?')[1]).get('submitted') === 'true';
  const isUserAuthenticated = Boolean(user);

  // 认证检查
  useEffect(() => {
    if (!authLoading && !isUserAuthenticated) {
      setLocation('/login?redirect=/view-application-status');
    }
  }, [authLoading, isUserAuthenticated, setLocation]);

  // 如果用户未认证，显示加载状态
  // Fetch application details
  const { data: application, isLoading, error, refetch: refetchApplication } = useQuery<ApplicationDetails>({
    queryKey: ['/api/v2/guide-applications/my-application', user?.id],
    queryFn: () => apiRequest("GET", "/api/v2/guide-applications/my-application"),
    enabled: !authLoading && isUserAuthenticated,
  });

  // 获取完整申请数据
  const { data: fullApplication } = useQuery({
    queryKey: [`/api/v2/guide-applications/${application?.id}`],
    queryFn: () => apiRequest("GET", `/api/v2/guide-applications/${application?.id}`),
    enabled: !authLoading && isUserAuthenticated && !!application?.id,
  });

  // 获取审批历史
  const { data: timelineData, isLoading: timelineLoading, refetch: refetchTimeline } = useQuery<{ timeline: ApprovalTimelineEntry[] }>({
    queryKey: [`/api/v2/guide-application-approvals-v2/timeline/${application?.id}`],
    queryFn: () => apiRequest("GET", `/api/v2/guide-application-approvals-v2/timeline/${application?.id}`),
    enabled: !authLoading && isUserAuthenticated && !!application?.id,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  // Lazy evaluation for approved applications
  useEffect(() => {
    const triggerLazyEvaluation = async () => {
      if (!application || !user || lazyEvaluationTriggered) {
        return;
      }

      // Only trigger for approved applications
      if (application.applicationStatus === 'approved') {
        console.log('[LANDING_PAGE] 🚀 Application is approved, checking user guide status...');
        setLazyEvaluationTriggered(true);

        try {
          const userId = user.id;

          // First check if user is already a guide
          console.log(`[LANDING_PAGE] Checking user guide status for user ${userId}`);
          const userStatus = await getUserGuideStatus(userId);
          
          if (userStatus.isGuide) {
            console.log('[LANDING_PAGE] ✅ User is already a guide, skipping lazy evaluation');
            return;
          }

          console.log(`[LANDING_PAGE] User is not a guide yet, triggering lazy evaluation for application ${application.id}`);
          
          // Trigger lazy evaluation
          const result = await triggerLazyEvaluationForApprovedApplication(application.id, userId);
          
          if (result.success) {
            console.log('[LANDING_PAGE] ✅ Lazy evaluation successful:', result.message);
            toast({
              title: intl.formatMessage({ id: 'viewApplicationStatus.congratulations' }),
              description: intl.formatMessage({ id: 'viewApplicationStatus.guideProfileGenerated' }),
            });
          } else {
            console.log('[LANDING_PAGE] ⚠️ Lazy evaluation result:', result.message);
            // Don't show error toast for expected cases like "already a guide"
            if (!result.message.includes('already') && !result.message.includes('already has')) {
              toast({
                title: intl.formatMessage({ id: 'viewApplicationStatus.processing' }),
                description: intl.formatMessage({ id: 'viewApplicationStatus.generatingGuideProfile' }),
                variant: "default"
              });
            }
          }
        } catch (error) {
          console.error('[LANDING_PAGE] Error triggering lazy evaluation:', error);
          // Don't show error toast to avoid confusing the user
        }
      }
    };

    triggerLazyEvaluation();
  }, [application, intl, lazyEvaluationTriggered, toast, user]);

  // 文件上传处理
  const handleFileUpload = async (file: File, onProgress?: (percent: number) => void) => {
    try {
      return await uploadWithProgress('/api/v2/guide-applications/supplemental-material-upload', file, onProgress);
    } catch {
      // Shown beside the file, which keeps Retry and Remove.
      throw new Error(intl.formatMessage({ id: 'viewApplicationStatus.fileUploadFailed' }));
    }
  };

  // 提交补充材料
  const handleSubmitSupplemental = async (data: any) => {
    await apiRequest("POST", `/api/v2/guide-application-approvals-v2/submit-supplemental-materials`, data);
  };

  // Toast通知
  const handleToast = (options: { title: string; description?: string; variant?: string }) => {
    toast({
      ...options,
      variant: options.variant as "default" | "destructive" | undefined
    });
  };

  // 下载PDF
  const handleDownloadPDF = async () => {
    try {
      if (!application) return;
      
      const pdfTag = application.internalTags?.find(tag => tag.startsWith('pdf:'));
      if (pdfTag) {
        const pdfUrl = pdfTag.replace('pdf:', '');
        console.log('打开PDF URL:', pdfUrl);
        
        // 在新窗口打开PDF
        const newWindow = window.open(pdfUrl, '_blank');
        if (newWindow) {
          toast({
            title: intl.formatMessage({ id: 'viewApplicationStatus.pdfOpened' }),
            description: intl.formatMessage({ id: 'viewApplicationStatus.pdfOpenedInNewWindow' }),
          });
        } else {
          // 如果弹窗被阻止，尝试直接下载
          const link = document.createElement('a');
          link.href = pdfUrl;
          link.download = `guide-application-${application.id}.pdf`;
          link.target = '_blank';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          
          toast({
            title: intl.formatMessage({ id: 'viewApplicationStatus.pdfDownloadStarted' }),
            description: intl.formatMessage({ id: 'viewApplicationStatus.pdfDownloadStartedDescription' }),
          });
        }
      } else {
        toast({
          title: intl.formatMessage({ id: 'viewApplicationStatus.pdfNotAvailable' }),
          description: intl.formatMessage({ id: 'viewApplicationStatus.pdfGenerating' }),
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('下载PDF失败:', error);
      toast({
        title: intl.formatMessage({ id: 'viewApplicationStatus.downloadFailed' }),
        description: intl.formatMessage({ id: 'viewApplicationStatus.pdfDownloadFailed' }),
        variant: "destructive",
      });
    }
  };

  // 导航处理
  const handleNavigateToGuide = () => {
    window.location.assign(getMarketplaceUrl(getApprovedGuideLoginPath()));
  };

  const handleNavigateToBecomeGuide = () => {
    window.location.href = "/become-guide?resume=1";
  };

  if (authLoading || !isUserAuthenticated) {
    return (
      <div className="min-h-screen bg-yellow-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-yellow-500 mx-auto mb-4"></div>
          <p className="text-gray-600">{intl.formatMessage({ id: 'viewApplicationStatus.verifyingIdentity' })}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-yellow-50 pb-12">
      <ApplicationStatus
        application={application}
        fullApplication={fullApplication}
        timelineData={timelineData}
        isLoading={isLoading}
        error={error}
        timelineLoading={timelineLoading}
        isJustSubmitted={isJustSubmitted}
        onRefetchTimeline={refetchTimeline}
        onRefetchApplication={() => void refetchApplication()}
        rebuildPdfHref={application ? getMarketplaceUrl(`/pdf-preview/${application.id}?archive=1`) : undefined}
        onDownloadPDF={handleDownloadPDF}
        onNavigateToBecomeGuide={handleNavigateToBecomeGuide}
        personalityCard={
          <PersonalityProfileCard
            api={personalityReviewApi}
            ui={{ Card, CardContent, CardHeader, CardTitle, Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue }}
            onError={(title) => toast({ title, variant: "destructive" })}
          />
        }
        onFileUpload={handleFileUpload}
        onSubmitSupplemental={handleSubmitSupplemental}
        onToast={handleToast}
        Card={Card}
        CardContent={CardContent}
        CardHeader={CardHeader}
        CardTitle={CardTitle}
        Button={Button}
        Badge={Badge}
        Textarea={Textarea}
        Input={Input}
        Label={Label}
        CheckCircle={CheckCircle}
        Clock={Clock}
        AlertCircle={AlertCircle}
        XCircle={XCircle}
        Download={Download}
        Upload={Upload}
        FileText={FileText}
        History={History}
      />

      {application?.applicationStatus === 'approved' && (
        <div className="mx-auto -mt-6 max-w-4xl px-4">
          <Card className="rounded-2xl border-green-200 shadow-lg">
            <CardHeader>
              <CardTitle>
                {intl.formatMessage({ id: 'viewApplicationStatus.guideDashboardReadyTitle' })}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-gray-600">
                {intl.formatMessage({ id: 'viewApplicationStatus.guideDashboardReadyDescription' })}
              </p>
              <Button
                type="button"
                className="bg-yellow-500 text-black hover:bg-yellow-600"
                onClick={handleNavigateToGuide}
              >
                {intl.formatMessage({ id: 'viewApplicationStatus.loginToYaotu' })}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
