using FluentValidation;
using QuestClass.Core.Common.Api;

namespace QuestClass.Core.Features.Kokpit.GetAgenda
{
    public sealed class GetAgendaValidator : AbstractValidator<GetAgendaRequest>
    {
        public GetAgendaValidator()
        {
            RuleFor(request => request.From)
                .Must(from => TryParse(from, out _))
                .WithMessage("From must be an ISO 8601 date and time.");

            RuleFor(request => request.To)
                .Must(to => TryParse(to, out _))
                .WithMessage("To must be an ISO 8601 date and time.");

            RuleFor(request => request.To)
                .Must((request, _) => Span(request) > TimeSpan.Zero)
                .WithMessage("To must be later than From.")
                .Must((request, _) => Span(request) <= TimeSpan.FromDays(GetAgendaRequest.MaxDays))
                .WithMessage($"The range may span at most {GetAgendaRequest.MaxDays} days.")
                .When(request => TryParse(request.From, out _) && TryParse(request.To, out _));
        }

        private static TimeSpan Span(GetAgendaRequest request)
        {
            TryParse(request.From, out var from);
            TryParse(request.To, out var to);

            return to - from;
        }

        private static bool TryParse(string? value, out DateTimeOffset time)
        {
            var isRead = QueryValues.TryParseTime(value, out var parsed) && parsed is not null;
            time = parsed ?? default;

            return isRead;
        }
    }
}
