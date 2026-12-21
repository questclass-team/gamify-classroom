using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.SystemMessages.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.SystemMessages.Get
{
    /// <summary>Any signed-in user reads the system message; after it expires there is none.</summary>
    public sealed class GetSystemMessageHandler
    {
        private readonly ISystemMessageRepository _systemMessageRepository;
        private readonly TimeProvider _timeProvider;

        public GetSystemMessageHandler(ISystemMessageRepository systemMessageRepository, TimeProvider timeProvider)
        {
            _systemMessageRepository = systemMessageRepository;
            _timeProvider = timeProvider;
        }

        /// <returns>The message, or null when there is none or it has expired.</returns>
        public async Task<Result<SystemMessageResponse?>> HandleAsync(CancellationToken cancellationToken = default)
        {
            // Expiry is checked when the message is read, so nothing has to remove it in the background.
            var entry = await _systemMessageRepository.GetActiveAsync(_timeProvider.GetUtcNow(), cancellationToken);

            return Result<SystemMessageResponse?>.Success(entry?.ToResponse());
        }
    }
}
