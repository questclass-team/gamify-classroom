using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.UploadBanner
{
    [Route("api/core/groups/{groupId:guid}/course/banner")]
    [Tags("Courses")]
    public sealed class UploadBannerEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Sets or replaces the course banner (the group's teacher only). The image is shown in the course and in the
        /// group lists; its address works without a token, so an image tag can load it.
        /// </summary>
        /// <response code="200">The banner.</response>
        /// <response code="400">Not a PNG, JPEG or WebP image of at most 2 MB (<c>errors.File</c>), or a focus outside
        /// 0–1 (<c>errors.FocusX</c>, <c>errors.FocusY</c>).</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's.</response>
        /// <response code="409">The group is archived.</response>
        /// <response code="413">The request is larger than 21 MB (answered by nginx).</response>
        [HttpPut]
        [Consumes("multipart/form-data")]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [RequestSizeLimit(MediaLimits.RequestMaxBytes)]
        [ProducesResponseType(typeof(CourseBannerResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status413PayloadTooLarge)]
        public async Task<ActionResult<CourseBannerResponse>> Handle(
            Guid groupId,
            [FromForm] UploadBannerRequest request,
            [FromServices] UploadBannerHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, request, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
