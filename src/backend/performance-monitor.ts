/**
 * Performance monitoring for backend API
 */

import { performance } from 'perf_hooks';
import { EventEmitter } from 'events';

/**
 * Performance metrics for API operations
 */
export interface ApiPerformanceMetrics {
  operationName: string;
  endpoint: string;
  method: string;
  startTime: number;
  endTime: number;
  duration: number;
  memoryBefore: number;
  memoryAfter: number;
  memoryUsed: number;
  requestSize: number;
  responseSize: number;
  statusCode: number;
  userId?: string;
  requestId: string;
  timestamp: Date;
}

/**
 * Aggregated performance statistics
 */
export interface PerformanceStats {
  totalRequests: number;
  averageResponseTime: number;
  medianResponseTime: number;
  p95ResponseTime: number;
  p99ResponseTime: number;
  errorRate: number;
  throughput: number; // requests per second
  memoryUsage: {
    average: number;
    peak: number;
    current: number;
  };
  slowestEndpoints: Array<{
    endpoint: string;
    averageTime: number;
    requestCount: number;
  }>;
  errorsByEndpoint: Record<string, number>;
  timeRange: {
    start: Date;
    end: Date;
  };
}

/**
 * Performance alert configuration
 */
export interface AlertConfig {
  responseTimeThreshold: number; // milliseconds
  errorRateThreshold: number; // percentage
  memoryThreshold: number; // bytes
  throughputThreshold: number; // requests per second
  enabled: boolean;
}

/**
 * Performance monitor for backend API
 */
export class ApiPerformanceMonitor extends EventEmitter {
  private metrics: ApiPerformanceMetrics[] = [];
  private maxMetricsHistory: number = 10000;
  private alertConfig: AlertConfig;
  private startTime: number;

  constructor(maxHistory: number = 10000) {
    super();
    this.maxMetricsHistory = maxHistory;
    this.startTime = Date.now();
    this.alertConfig = {
      responseTimeThreshold: 5000, // 5 seconds
      errorRateThreshold: 5, // 5%
      memoryThreshold: 500 * 1024 * 1024, // 500MB
      throughputThreshold: 1, // 1 req/sec minimum
      enabled: true
    };
  }

  /**
   * Start timing an operation
   */
  startTiming(
    operationName: string,
    endpoint: string,
    method: string,
    requestId: string,
    requestSize: number = 0,
    userId?: string
  ): number {
    return performance.now();
  }

  /**
   * End timing and record metrics
   */
  endTiming(
    operationName: string,
    endpoint: string,
    method: string,
    requestId: string,
    startTime: number,
    statusCode: number,
    responseSize: number = 0,
    userId?: string
  ): void {
    const endTime = performance.now();
    const duration = endTime - startTime;
    const memoryUsage = process.memoryUsage();

    const metric: ApiPerformanceMetrics = {
      operationName,
      endpoint,
      method,
      startTime,
      endTime,
      duration,
      memoryBefore: 0, // Would need to be tracked separately
      memoryAfter: memoryUsage.heapUsed,
      memoryUsed: memoryUsage.heapUsed,
      requestSize: 0, // Would need to be passed from request
      responseSize,
      statusCode,
      userId,
      requestId,
      timestamp: new Date()
    };

    this.recordMetric(metric);
    this.checkAlerts(metric);
  }

  /**
   * Record a performance metric
   */
  recordMetric(metric: ApiPerformanceMetrics): void {
    this.metrics.push(metric);

    // Maintain history limit
    if (this.metrics.length > this.maxMetricsHistory) {
      this.metrics.shift();
    }

    // Emit metric event for real-time monitoring
    this.emit('metric', metric);
  }

  /**
   * Get performance statistics
   */
  getStats(timeRangeMs?: number): PerformanceStats {
    const now = Date.now();
    const cutoffTime = timeRangeMs ? now - timeRangeMs : this.startTime;
    
    const relevantMetrics = this.metrics.filter(
      m => m.timestamp.getTime() >= cutoffTime
    );

    if (relevantMetrics.length === 0) {
      return this.getEmptyStats();
    }

    const durations = relevantMetrics.map(m => m.duration).sort((a, b) => a - b);
    const errors = relevantMetrics.filter(m => m.statusCode >= 400);
    const memoryUsages = relevantMetrics.map(m => m.memoryUsed);

    // Calculate percentiles
    const p95Index = Math.floor(durations.length * 0.95);
    const p99Index = Math.floor(durations.length * 0.99);
    const medianIndex = Math.floor(durations.length * 0.5);

    // Group by endpoint for analysis
    const endpointStats = this.groupByEndpoint(relevantMetrics);
    const errorsByEndpoint = this.groupErrorsByEndpoint(errors);

    // Calculate throughput
    const timeRangeSeconds = (now - cutoffTime) / 1000;
    const throughput = relevantMetrics.length / timeRangeSeconds;

    return {
      totalRequests: relevantMetrics.length,
      averageResponseTime: durations.reduce((a, b) => a + b, 0) / durations.length,
      medianResponseTime: durations[medianIndex] || 0,
      p95ResponseTime: durations[p95Index] || 0,
      p99ResponseTime: durations[p99Index] || 0,
      errorRate: (errors.length / relevantMetrics.length) * 100,
      throughput,
      memoryUsage: {
        average: memoryUsages.reduce((a, b) => a + b, 0) / memoryUsages.length,
        peak: Math.max(...memoryUsages),
        current: process.memoryUsage().heapUsed
      },
      slowestEndpoints: endpointStats
        .sort((a, b) => b.averageTime - a.averageTime)
        .slice(0, 10),
      errorsByEndpoint,
      timeRange: {
        start: new Date(cutoffTime),
        end: new Date(now)
      }
    };
  }

  /**
   * Get real-time metrics
   */
  getRealTimeMetrics(): {
    currentMemory: number;
    activeRequests: number;
    recentResponseTime: number;
    recentThroughput: number;
  } {
    const recentMetrics = this.metrics.slice(-100); // Last 100 requests
    const now = Date.now();
    const oneMinuteAgo = now - 60000;

    const recentMinuteMetrics = this.metrics.filter(
      m => m.timestamp.getTime() >= oneMinuteAgo
    );

    return {
      currentMemory: process.memoryUsage().heapUsed,
      activeRequests: 0, // Would need to track active requests separately
      recentResponseTime: recentMetrics.length > 0 
        ? recentMetrics.reduce((sum, m) => sum + m.duration, 0) / recentMetrics.length
        : 0,
      recentThroughput: recentMinuteMetrics.length / 60 // per second
    };
  }

  /**
   * Get metrics by endpoint
   */
  getMetricsByEndpoint(endpoint: string, timeRangeMs?: number): ApiPerformanceMetrics[] {
    const cutoffTime = timeRangeMs ? Date.now() - timeRangeMs : 0;
    
    return this.metrics.filter(
      m => m.endpoint === endpoint && m.timestamp.getTime() >= cutoffTime
    );
  }

  /**
   * Get slow requests
   */
  getSlowRequests(thresholdMs: number = 5000, limit: number = 50): ApiPerformanceMetrics[] {
    return this.metrics
      .filter(m => m.duration > thresholdMs)
      .sort((a, b) => b.duration - a.duration)
      .slice(0, limit);
  }

  /**
   * Get error requests
   */
  getErrorRequests(limit: number = 50): ApiPerformanceMetrics[] {
    return this.metrics
      .filter(m => m.statusCode >= 400)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Clear metrics history
   */
  clearMetrics(): void {
    this.metrics = [];
    this.emit('metricsCleared');
  }

  /**
   * Update alert configuration
   */
  updateAlertConfig(config: Partial<AlertConfig>): void {
    this.alertConfig = { ...this.alertConfig, ...config };
  }

  /**
   * Get alert configuration
   */
  getAlertConfig(): AlertConfig {
    return { ...this.alertConfig };
  }

  /**
   * Export metrics for external analysis
   */
  exportMetrics(format: 'json' | 'csv' = 'json'): string {
    if (format === 'csv') {
      return this.exportToCsv();
    }
    return JSON.stringify(this.metrics, null, 2);
  }

  /**
   * Check for performance alerts
   */
  private checkAlerts(metric: ApiPerformanceMetrics): void {
    if (!this.alertConfig.enabled) return;

    // Response time alert
    if (metric.duration > this.alertConfig.responseTimeThreshold) {
      this.emit('alert', {
        type: 'slow_response',
        metric,
        threshold: this.alertConfig.responseTimeThreshold,
        message: `Slow response detected: ${metric.duration}ms for ${metric.endpoint}`
      });
    }

    // Memory usage alert
    if (metric.memoryUsed > this.alertConfig.memoryThreshold) {
      this.emit('alert', {
        type: 'high_memory',
        metric,
        threshold: this.alertConfig.memoryThreshold,
        message: `High memory usage: ${Math.round(metric.memoryUsed / 1024 / 1024)}MB`
      });
    }

    // Error rate alert (check recent error rate)
    const recentMetrics = this.metrics.slice(-100);
    const recentErrors = recentMetrics.filter(m => m.statusCode >= 400);
    const errorRate = (recentErrors.length / recentMetrics.length) * 100;

    if (errorRate > this.alertConfig.errorRateThreshold) {
      this.emit('alert', {
        type: 'high_error_rate',
        metric,
        threshold: this.alertConfig.errorRateThreshold,
        message: `High error rate: ${errorRate.toFixed(2)}%`
      });
    }
  }

  /**
   * Group metrics by endpoint
   */
  private groupByEndpoint(metrics: ApiPerformanceMetrics[]): Array<{
    endpoint: string;
    averageTime: number;
    requestCount: number;
  }> {
    const groups: Record<string, { totalTime: number; count: number }> = {};

    for (const metric of metrics) {
      if (!groups[metric.endpoint]) {
        groups[metric.endpoint] = { totalTime: 0, count: 0 };
      }
      groups[metric.endpoint].totalTime += metric.duration;
      groups[metric.endpoint].count++;
    }

    return Object.entries(groups).map(([endpoint, data]) => ({
      endpoint,
      averageTime: data.totalTime / data.count,
      requestCount: data.count
    }));
  }

  /**
   * Group errors by endpoint
   */
  private groupErrorsByEndpoint(errors: ApiPerformanceMetrics[]): Record<string, number> {
    const groups: Record<string, number> = {};

    for (const error of errors) {
      groups[error.endpoint] = (groups[error.endpoint] || 0) + 1;
    }

    return groups;
  }

  /**
   * Get empty stats structure
   */
  private getEmptyStats(): PerformanceStats {
    return {
      totalRequests: 0,
      averageResponseTime: 0,
      medianResponseTime: 0,
      p95ResponseTime: 0,
      p99ResponseTime: 0,
      errorRate: 0,
      throughput: 0,
      memoryUsage: {
        average: 0,
        peak: 0,
        current: process.memoryUsage().heapUsed
      },
      slowestEndpoints: [],
      errorsByEndpoint: {},
      timeRange: {
        start: new Date(),
        end: new Date()
      }
    };
  }

  /**
   * Export metrics to CSV format
   */
  private exportToCsv(): string {
    const headers = [
      'timestamp', 'operationName', 'endpoint', 'method', 'duration',
      'statusCode', 'memoryUsed', 'requestSize', 'responseSize', 'requestId'
    ];

    const rows = this.metrics.map(m => [
      m.timestamp.toISOString(),
      m.operationName,
      m.endpoint,
      m.method,
      m.duration.toString(),
      m.statusCode.toString(),
      m.memoryUsed.toString(),
      m.requestSize.toString(),
      m.responseSize.toString(),
      m.requestId
    ]);

    return [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
  }
}