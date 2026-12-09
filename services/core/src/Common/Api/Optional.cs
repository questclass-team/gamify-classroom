using System.Text.Json;
using System.Text.Json.Serialization;

namespace QuestClass.Core.Common.Api
{
    /// <summary>
    /// A JSON property of a PATCH request that may be left out. <see cref="IsSet"/> tells a missing property (keep the
    /// stored value) from one sent as <c>null</c> (clear it), which a plain nullable cannot.
    /// </summary>
    [JsonConverter(typeof(OptionalJsonConverterFactory))]
    public readonly record struct Optional<T>
    {
        public Optional(T value)
        {
            IsSet = true;
            Value = value;
        }

        /// <summary>True when the request contained the property, even as <c>null</c>.</summary>
        public bool IsSet { get; }

        /// <summary>The sent value; <c>default</c> when the property was left out.</summary>
        public T Value { get; }
    }

    public sealed class OptionalJsonConverterFactory : JsonConverterFactory
    {
        public override bool CanConvert(Type typeToConvert)
        {
            return typeToConvert.IsGenericType && typeToConvert.GetGenericTypeDefinition() == typeof(Optional<>);
        }

        public override JsonConverter CreateConverter(Type typeToConvert, JsonSerializerOptions options)
        {
            var valueType = typeToConvert.GetGenericArguments()[0];

            return (JsonConverter)Activator.CreateInstance(typeof(OptionalJsonConverter<>).MakeGenericType(valueType))!;
        }

        private sealed class OptionalJsonConverter<T> : JsonConverter<Optional<T>>
        {
            // Without this, a JSON null would skip the converter and leave the property "not set".
            public override bool HandleNull => true;

            public override Optional<T> Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
            {
                return new Optional<T>(JsonSerializer.Deserialize<T>(ref reader, options)!);
            }

            public override void Write(Utf8JsonWriter writer, Optional<T> value, JsonSerializerOptions options)
            {
                JsonSerializer.Serialize(writer, value.Value, options);
            }
        }
    }
}
