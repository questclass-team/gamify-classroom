using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Csv;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.AuditLog.Export
{
    [Route("api/core/admin/events/export.csv")]
    [Tags("Event log")]
    public sealed class ExportAuditEventsEndpoint : ApiControllerBase
    {
        /// <summary>
        /// The event log as a CSV file (admin only), newest first, with the same filters as the list and no pages:
        /// UTF-8 with BOM, ";" between cells, columns Data; Rodzaj; Kto; Czego dotyczy; Szczegóły, times in Poland.
        /// </summary>
        /// <param name="request">The filters.</param>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="200">The file "zdarzenia-RRRR-MM-DD.csv".</response>
        /// <response code="400">An unknown type, a date that is not ISO 8601, or to not later than from.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not an admin.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Admin)]
        [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK, "text/csv")]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        public async Task<IActionResult> Handle(
            [FromQuery] ExportAuditEventsRequest request,
            [FromServices] ExportAuditEventsHandler handler,
            CancellationToken cancellationToken)
        {
            var result = await handler.HandleAsync(request, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return File(result.Value.Content, CsvBuilder.ContentType, result.Value.FileName);
        }
    }
}
