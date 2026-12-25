using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Csv;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Grades.ExportGrades
{
    [Route("api/core/groups/{groupId:guid}/course/grades/export.csv")]
    [Tags("Grades")]
    public sealed class ExportGradesEndpoint : ApiControllerBase
    {
        /// <summary>
        /// The gradebook as a CSV file (the group's teacher only; also for an archived group): UTF-8 with BOM, ";" between
        /// cells, decimal commas. Activities students can see, a sum per section, the total and the percentage.
        /// </summary>
        /// <response code="200">The file "&lt;group&gt;-oceny-RRRR-MM-DD.csv".</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK, "text/csv")]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<IActionResult> Handle(
            Guid groupId,
            [FromServices] ExportGradesHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, cancellationToken);

            return result.IsFailure
                ? HandleFailure(result)
                : File(result.Value.Content, CsvBuilder.ContentType, result.Value.FileName);
        }
    }
}
