using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace QuestClass.Core.Common.Api
{
    public sealed class GlobalExceptionHandler : IExceptionHandler
    {
        private readonly IProblemDetailsService _problemDetailsService;
        private readonly ILogger<GlobalExceptionHandler> _logger;

        public GlobalExceptionHandler(
            IProblemDetailsService problemDetailsService,
            ILogger<GlobalExceptionHandler> logger)
        {
            _problemDetailsService = problemDetailsService;
            _logger = logger;
        }

        public async ValueTask<bool> TryHandleAsync(
            HttpContext httpContext,
            Exception exception,
            CancellationToken cancellationToken)
        {
            if (exception is OperationCanceledException &&
                httpContext.RequestAborted.IsCancellationRequested)
            {
                _logger.LogInformation(
                    "Request canceled by the client. Method: {Method}, Path: {Path}",
                    httpContext.Request.Method,
                    httpContext.Request.Path);

                if (!httpContext.Response.HasStarted)
                {
                    httpContext.Response.StatusCode = StatusCodes.Status499ClientClosedRequest;
                }

                return true;
            }

            // The server refused to read the request, for example a body over the endpoint's size limit (413).
            if (exception is BadHttpRequestException badRequest)
            {
                _logger.LogInformation(
                    "Request refused with {StatusCode}: {Reason}. Method: {Method}, Path: {Path}",
                    badRequest.StatusCode,
                    badRequest.Message,
                    httpContext.Request.Method,
                    httpContext.Request.Path);

                httpContext.Response.StatusCode = badRequest.StatusCode;

                return await _problemDetailsService.TryWriteAsync(new ProblemDetailsContext
                {
                    HttpContext = httpContext,
                    Exception = exception,
                    ProblemDetails = new ProblemDetails
                    {
                        Status = badRequest.StatusCode,
                        Detail = badRequest.StatusCode == StatusCodes.Status413PayloadTooLarge
                            ? "The request is too large."
                            : "The request could not be read."
                    }
                });
            }

            _logger.LogError(
                exception,
                "Unhandled exception while processing {Method} {Path}",
                httpContext.Request.Method,
                httpContext.Request.Path);

            httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;

            return await _problemDetailsService.TryWriteAsync(new ProblemDetailsContext
            {
                HttpContext = httpContext,
                Exception = exception,
                ProblemDetails = new ProblemDetails
                {
                    Status = StatusCodes.Status500InternalServerError,
                    Title = "Server Error",
                    Detail = "An unexpected system error occurred. Please try again later."
                }
            });
        }
    }
}
