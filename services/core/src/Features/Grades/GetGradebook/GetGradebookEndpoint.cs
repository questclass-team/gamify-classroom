using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Grades.Shared;

namespace QuestClass.Core.Features.Grades.GetGradebook
{
    [Route("api/core/groups/{groupId:guid}/course/grades")]
    [Tags("Grades")]
    public sealed class GetGradebookEndpoint : ApiControllerBase
    {
        /// <summary>
        /// The gradebook (the group's teacher only; also for an archived group): every student with the grades of
        /// assignments and the counted scores of quizzes. Hidden activities are marked and count in no total.
        /// </summary>
        /// <response code="200">The gradebook.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(GradebookResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<ActionResult<GradebookResponse>> Handle(
            Guid groupId,
            [FromServices] GetGradebookHandler handler,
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
                : Ok(result.Value);
        }
    }
}
