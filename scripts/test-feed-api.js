const axios = require('axios');

const testFeedAPI = async () => {
    try {
        console.log('🧪 Testing feed API endpoint...\n');
        
        const startTime = Date.now();
        const response = await axios.post(
            'http://192.168.29.136:5000/api/feed/68da749ffdfc0c0567400647',
            { limit: 10 },
            {
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer test-token'
                },
                timeout: 60000 // 60 seconds
            }
        );
        
        const responseTime = Date.now() - startTime;
        
        console.log('✅ Feed API Response:');
        console.log(`   Status: ${response.status}`);
        console.log(`   Response time: ${responseTime}ms`);
        console.log(`   Success: ${response.data.success}`);
        
        if (response.data.data) {
            console.log(`   Posts count: ${response.data.data.posts?.length || 0}`);
        }
        
        if (responseTime > 30000) {
            console.log('\n⚠️  WARNING: Response took longer than 30 seconds!');
        } else if (responseTime > 10000) {
            console.log('\n⚠️  Response is slow (>10 seconds)');
        } else {
            console.log('\n✅ Response time is good!');
        }
        
        process.exit(0);
    } catch (error) {
        console.error('❌ Feed API Error:', error.message);
        if (error.response) {
            console.error('   Status:', error.response.status);
            console.error('   Data:', error.response.data);
        }
        process.exit(1);
    }
};

testFeedAPI();
