using QuestClass.Core.Common.AuditLog;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.SystemMessages.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.SystemMessages.Publish
{
    /// <summary>
    /// The administrator publishes the system message, replacing the current one; it is shown to every signed-in user
    /// until it expires, and the event log records the change.
    /// </summary>
    public sealed class PublishSystemMessageHandler
    {
        private readonly ISystemMessageRepository _systemMessageRepository;
        private readonly IUserRepository _userRepository;
        private readonly TimeProvider _timeProvider;
        private readonly ILogger<PublishSystemMessageHandler> _logger;

        public PublishSystemMessageHandler(
            ISystemMessageRepository systemMessageRepository,
            IUserRepository userRepository,
            TimeProvider timeProvider,
            ILogger<PublishSystemMessageHandler> logger)
        {
            _systemMessageRepository = systemMessageRepository;
            _userRepository = userRepository;
            _timeProvider = timeProvider;
            _logger = logger;
        }

        /// <remarks><see cref="PublishSystemMessageValidator"/> has already checked the text, level and presence of
        /// expiresAt.</remarks>
        public async Task<Result<SystemMessageResponse>> HandleAsync(
            Guid adminId,
            PublishSystemMessageRequest request,
            CancellationToken cancellationToken = default)
        {
            var now = _timeProvider.GetUtcNow().ToDatabasePrecision();
            var expiresAt = request.ExpiresAt!.Value.ToDatabasePrecision();

            if (expiresAt <= now)
            {
                return Result<SystemMessageResponse>.Failure(SystemMessageErrors.ExpiresInThePast());
            }

            if (expiresAt > now + SystemMessage.MaxLifetime)
            {
                return Result<SystemMessageResponse>.Failure(SystemMessageErrors.ExpiresTooLate());
            }

            var admin = await _userRepository.GetByIdAsync(adminId, cancellationToken);

            if (admin is null)
            {
                return Result<SystemMessageResponse>.Failure(AuthErrors.SessionUserNotFound());
            }

            var message = new SystemMessage
            {
                Text = request.Text!.Trim(),
                Level = request.Level!,
                ExpiresAt = expiresAt,
                UpdatedAt = now,
                UpdatedById = admin.Id
            };

            await _systemMessageRepository.PublishAsync(
                message,
                AuditEvents.SystemMessagePublished(admin.Id, message, now),
                cancellationToken);

            _logger.LogInformation(
                "System message published. Level: {Level}, ExpiresAt: {ExpiresAt}, AdminId: {AdminId}",
                message.Level,
                message.ExpiresAt,
                admin.Id);

            return Result<SystemMessageResponse>.Success(message.ToResponse(admin.DisplayName));
        }
    }
}
