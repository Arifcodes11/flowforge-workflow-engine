package com.flowforge.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Every limit in FlowForge, configurable via application.yml / environment.
 * Defaults are deliberately conservative: check and tune them before deploying
 * anywhere (see README "Before you deploy: check limits").
 */
@ConfigurationProperties(prefix = "flowforge.limits")
public class LimitsProperties {
    // Rate limiting (requests per minute, in-memory token bucket per instance)
    private int generalRequestsPerMinute = 300;
    private int authRequestsPerMinute = 10;
    private int webhookRequestsPerMinute = 60;
    private int runStartRequestsPerMinute = 30;
    // Payload
    private int maxRequestBytes = 262_144;          // 256 KB
    private int maxWorkflowJsonBytes = 131_072;     // 128 KB
    private int maxNodesPerWorkflow = 100;
    private int maxEdgesPerWorkflow = 200;
    private int maxPageSize = 50;
    // Execution
    private int maxStepsPerRun = 100;
    private int workerThreads = 8;
    private int workerQueueCapacity = 100;
    private int stepTimeoutSeconds = 30;
    private long runTimeoutSeconds = 604_800;       // 7 days (delays can be long)
    private int maxRetriesCap = 5;
    private long retryBackoffMaxMs = 60_000;
    private long delayMinSeconds = 0;
    private long delayMaxSeconds = 2_592_000;       // 30 days
    private int maxConcurrentRunsPerUser = 5;
    // HTTP node safety
    private boolean allowPrivateHttpTargets = false; // SSRF guard; local-dev opt-in only
    private int httpConnectTimeoutSeconds = 5;
    private int httpReadTimeoutSeconds = 10;
    private int httpMaxResponseBytes = 65_536;       // 64 KB
    private int httpMaxRedirects = 3;
    // Email quota
    private int emailQuotaPerUserPerDay = 100;
    private int emailMaxRecipients = 1;
    // Retention (0 = keep forever; set >0 to auto-delete old terminal runs)
    private int runRetentionDays = 0;

    public int getGeneralRequestsPerMinute() { return generalRequestsPerMinute; }
    public void setGeneralRequestsPerMinute(int v) { this.generalRequestsPerMinute = v; }
    public int getAuthRequestsPerMinute() { return authRequestsPerMinute; }
    public void setAuthRequestsPerMinute(int v) { this.authRequestsPerMinute = v; }
    public int getWebhookRequestsPerMinute() { return webhookRequestsPerMinute; }
    public void setWebhookRequestsPerMinute(int v) { this.webhookRequestsPerMinute = v; }
    public int getRunStartRequestsPerMinute() { return runStartRequestsPerMinute; }
    public void setRunStartRequestsPerMinute(int v) { this.runStartRequestsPerMinute = v; }
    public int getMaxRequestBytes() { return maxRequestBytes; }
    public void setMaxRequestBytes(int v) { this.maxRequestBytes = v; }
    public int getMaxWorkflowJsonBytes() { return maxWorkflowJsonBytes; }
    public void setMaxWorkflowJsonBytes(int v) { this.maxWorkflowJsonBytes = v; }
    public int getMaxNodesPerWorkflow() { return maxNodesPerWorkflow; }
    public void setMaxNodesPerWorkflow(int v) { this.maxNodesPerWorkflow = v; }
    public int getMaxEdgesPerWorkflow() { return maxEdgesPerWorkflow; }
    public void setMaxEdgesPerWorkflow(int v) { this.maxEdgesPerWorkflow = v; }
    public int getMaxPageSize() { return maxPageSize; }
    public void setMaxPageSize(int v) { this.maxPageSize = v; }
    public int getMaxStepsPerRun() { return maxStepsPerRun; }
    public void setMaxStepsPerRun(int v) { this.maxStepsPerRun = v; }
    public int getWorkerThreads() { return workerThreads; }
    public void setWorkerThreads(int v) { this.workerThreads = v; }
    public int getWorkerQueueCapacity() { return workerQueueCapacity; }
    public void setWorkerQueueCapacity(int v) { this.workerQueueCapacity = v; }
    public int getStepTimeoutSeconds() { return stepTimeoutSeconds; }
    public void setStepTimeoutSeconds(int v) { this.stepTimeoutSeconds = v; }
    public long getRunTimeoutSeconds() { return runTimeoutSeconds; }
    public void setRunTimeoutSeconds(long v) { this.runTimeoutSeconds = v; }
    public int getMaxRetriesCap() { return maxRetriesCap; }
    public void setMaxRetriesCap(int v) { this.maxRetriesCap = v; }
    public long getRetryBackoffMaxMs() { return retryBackoffMaxMs; }
    public void setRetryBackoffMaxMs(long v) { this.retryBackoffMaxMs = v; }
    public long getDelayMinSeconds() { return delayMinSeconds; }
    public void setDelayMinSeconds(long v) { this.delayMinSeconds = v; }
    public long getDelayMaxSeconds() { return delayMaxSeconds; }
    public void setDelayMaxSeconds(long v) { this.delayMaxSeconds = v; }
    public int getMaxConcurrentRunsPerUser() { return maxConcurrentRunsPerUser; }
    public void setMaxConcurrentRunsPerUser(int v) { this.maxConcurrentRunsPerUser = v; }
    public boolean isAllowPrivateHttpTargets() { return allowPrivateHttpTargets; }
    public void setAllowPrivateHttpTargets(boolean v) { this.allowPrivateHttpTargets = v; }
    public int getHttpConnectTimeoutSeconds() { return httpConnectTimeoutSeconds; }
    public void setHttpConnectTimeoutSeconds(int v) { this.httpConnectTimeoutSeconds = v; }
    public int getHttpReadTimeoutSeconds() { return httpReadTimeoutSeconds; }
    public void setHttpReadTimeoutSeconds(int v) { this.httpReadTimeoutSeconds = v; }
    public int getHttpMaxResponseBytes() { return httpMaxResponseBytes; }
    public void setHttpMaxResponseBytes(int v) { this.httpMaxResponseBytes = v; }
    public int getHttpMaxRedirects() { return httpMaxRedirects; }
    public void setHttpMaxRedirects(int v) { this.httpMaxRedirects = v; }
    public int getEmailQuotaPerUserPerDay() { return emailQuotaPerUserPerDay; }
    public void setEmailQuotaPerUserPerDay(int v) { this.emailQuotaPerUserPerDay = v; }
    public int getEmailMaxRecipients() { return emailMaxRecipients; }
    public void setEmailMaxRecipients(int v) { this.emailMaxRecipients = v; }
    public int getRunRetentionDays() { return runRetentionDays; }
    public void setRunRetentionDays(int v) { this.runRetentionDays = v; }

    public int clampPageSize(Integer requested) {
        if (requested == null) return maxPageSize;
        return Math.max(1, Math.min(maxPageSize, requested));
    }
}
