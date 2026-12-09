using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Courses.DeleteBanner
{
    [Route("api/core/groups/{groupId:guid}/course/banner")]
    [Tags("Courses")]
    public sealed class DeleteBannerEndpoint : ApiControllerBase
    {
        /// <summary>Removes the course banner (the group's teacher only); also 204 when there is none.</summary>
        /// <response code="204">The course has no banner.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's.</response>
        /// <response code="409">The group is archived.</response>
        [HttpDelete]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<IActionResult> Handle(
            Guid groupId,
            [FromServices] DeleteBannerHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : NoContent();
        }
    }
}
