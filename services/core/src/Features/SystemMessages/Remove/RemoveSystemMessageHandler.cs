using QuestClass.Core.Common.AuditLog;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.SystemMessages.Remove
{
    /// <summary>The administrator takes the system message down before it expires.</summary>
    public sealed class RemoveSystemMessageHandler
    {
        private readonly ISystemMessageRepository _systemMessageRepository;
        private readonly TimeProvider _timeProvider;
        private readonly ILogger<RemoveSystemMessageHandler> _logger;

        public RemoveSystemMessageHandler(
            ISystemMessageRepository systemMessageRepository,
            TimeProvider timeProvider,
            ILogger<RemoveSystemMessageHandler> logger)
        {
            _systemMessageRepository = systemMessageRepository;
            _timeProvider = timeProvider;
            _logger = logger;
        }

        /// <summary>Succeeds also when there is no message; only a removal that happened is logged.</summary>
        public async Task<Result> HandleAsync(Guid adminId, CancellationToken cancellationToken = default)
        {
            var removed = await _systemMessageRepository.RemoveAsync(
                AuditEvents.SystemMessageRemoved(adminId, _timeProvider.GetUtcNow()),
                cancellationToken);

            if (removed)
            {
                _logger.LogInformation("System message removed. AdminId: {AdminId}", adminId);
            }

            return Result.Success();
        }
    }
}
